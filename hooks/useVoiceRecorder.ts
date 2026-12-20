"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { roomFetch } from "@/lib/bridge-session";

/** Hard stop so a forgotten mic can't record forever (and stays under the 10 MB cap). */
const MAX_RECORDING_MS = 3 * 60 * 1000;

function pickMimeType(): string {
  if (typeof MediaRecorder === "undefined") return "";
  for (const t of ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"]) {
    if (MediaRecorder.isTypeSupported(t)) return t;
  }
  return "";
}

export function canRecordAudio(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof MediaRecorder !== "undefined" &&
    Boolean(navigator.mediaDevices?.getUserMedia)
  );
}

export type RecorderPhase = "idle" | "recording" | "transcribing";

export type RecorderError = "permission" | "failed" | "too_long" | "unavailable" | "empty";

/**
 * Record speech with MediaRecorder and transcribe it server-side. Works in
 * every modern browser (including iPhone Safari and in-app browsers), unlike
 * the Web Speech API. The transcript is handed to `onText`; nothing is sent
 * to the other person.
 */
export function useVoiceRecorder(options: { roomId: string; onText: (text: string) => void }) {
  const { roomId, onText } = options;
  const [phase, setPhase] = useState<RecorderPhase>("idle");
  const [error, setError] = useState<RecorderError | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);

  const recRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timersRef = useRef<number[]>([]);
  /** Bumped by `cancel()`; late results from an older generation are dropped. */
  const genRef = useRef(0);
  const onTextRef = useRef(onText);
  onTextRef.current = onText;

  const cleanup = useCallback(() => {
    timersRef.current.forEach((t) => window.clearInterval(t));
    timersRef.current = [];
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    recRef.current = null;
  }, []);

  useEffect(() => () => {
    genRef.current++;
    try {
      recRef.current?.stop();
    } catch {
      /* already stopped */
    }
    cleanup();
  }, [cleanup]);

  const upload = useCallback(
    async (blob: Blob, gen: number) => {
      setPhase("transcribing");
      try {
        const form = new FormData();
        form.append("audio", blob, "speech");
        const res = await roomFetch(roomId, `/api/rooms/${encodeURIComponent(roomId)}/transcribe`, {
          method: "POST",
          body: form,
        });
        const data = (await res.json().catch(() => ({}))) as { text?: string; code?: string };
        if (gen !== genRef.current) return;
        if (!res.ok) {
          setError(
            data.code === "AI_UNAVAILABLE" ? "unavailable" : data.code === "TOO_LONG" ? "too_long" : "failed"
          );
          return;
        }
        const text = (data.text ?? "").trim();
        if (!text) setError("empty");
        else onTextRef.current(text);
      } catch {
        if (gen === genRef.current) setError("failed");
      } finally {
        if (gen === genRef.current) setPhase("idle");
      }
    },
    [roomId]
  );

  const start = useCallback(async () => {
    setError(null);
    const gen = ++genRef.current;
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setError("permission");
      return;
    }
    if (gen !== genRef.current) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }
    const mimeType = pickMimeType();
    const rec = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
    streamRef.current = stream;
    recRef.current = rec;
    chunksRef.current = [];
    rec.ondataavailable = (e) => {
      if (e.data.size > 0) chunksRef.current.push(e.data);
    };
    rec.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: rec.mimeType || mimeType || "audio/webm" });
      cleanup();
      if (gen !== genRef.current) {
        setPhase("idle");
        return;
      }
      if (blob.size < 1000) {
        setPhase("idle");
        setError("empty");
        return;
      }
      void upload(blob, gen);
    };
    rec.start(1000);
    const startedAt = Date.now();
    setElapsedMs(0);
    setPhase("recording");
    timersRef.current.push(
      window.setInterval(() => {
        const ms = Date.now() - startedAt;
        setElapsedMs(ms);
        if (ms >= MAX_RECORDING_MS && rec.state === "recording") rec.stop();
      }, 250)
    );
  }, [cleanup, upload]);

  /** Stop recording and transcribe what was said. */
  const stop = useCallback(() => {
    const rec = recRef.current;
    if (rec && rec.state === "recording") rec.stop();
  }, []);

  /** Abandon any recording or pending transcript (e.g. the draft was just sent). */
  const cancel = useCallback(() => {
    genRef.current++;
    const rec = recRef.current;
    if (rec && rec.state === "recording") rec.stop();
    else cleanup();
    setPhase("idle");
    setError(null);
  }, [cleanup]);

  return { phase, error, elapsedMs, start, stop, cancel, setError };
}
