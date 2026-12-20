"use client";

import { Loader2, Square, Volume2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useBridgeLocale } from "@/components/i18n/BridgeLocaleProvider";
import { roomFetch } from "@/lib/bridge-session";
import { cn } from "@/lib/utils";

/** messageId -> object URL of its mp3, kept for the life of the page. */
const audioUrls = new Map<string, string>();

/** Only one message speaks at a time across the whole thread. */
let current: { audio: HTMLAudioElement; owner: string; onEnd: () => void } | null = null;

function stopCurrent() {
  if (!current) return;
  current.audio.pause();
  current.onEnd();
  current = null;
}

/**
 * Reads a shared (already mediated) message aloud in a calm voice. Only text
 * that is already in the shared thread is ever spoken.
 */
export function ListenButton({
  roomId,
  messageId,
  className,
}: {
  roomId: string;
  messageId: string;
  className?: string;
}) {
  const { t } = useBridgeLocale();
  const [state, setState] = useState<"idle" | "loading" | "playing" | "error">("idle");

  useEffect(
    () => () => {
      if (current?.owner === messageId) stopCurrent();
    },
    [messageId]
  );

  async function play() {
    if (state === "playing") {
      stopCurrent();
      return;
    }
    stopCurrent();
    try {
      let url = audioUrls.get(messageId);
      if (!url) {
        setState("loading");
        const res = await roomFetch(
          roomId,
          `/api/rooms/${encodeURIComponent(roomId)}/messages/${encodeURIComponent(messageId)}/speech`,
          { method: "POST" }
        );
        if (!res.ok) throw new Error("speech failed");
        url = URL.createObjectURL(await res.blob());
        audioUrls.set(messageId, url);
      }
      const audio = new Audio(url);
      const onEnd = () => setState("idle");
      audio.onended = () => {
        if (current?.audio === audio) current = null;
        onEnd();
      };
      current = { audio, owner: messageId, onEnd };
      setState("playing");
      await audio.play();
    } catch {
      setState("error");
    }
  }

  const label =
    state === "playing"
      ? t.voice.stopListening
      : state === "loading"
        ? t.voice.loadingAudio
        : state === "error"
          ? t.voice.listenFailed
          : t.voice.listen;

  return (
    <button
      type="button"
      onClick={() => void play()}
      disabled={state === "loading"}
      aria-pressed={state === "playing"}
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium text-bridge-ink transition hover:bg-bridge-mist hover:text-bridge-sage disabled:opacity-60",
        state === "playing" && "bg-bridge-mist text-bridge-sage",
        state === "error" && "text-red-700",
        className
      )}
    >
      {state === "loading" ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
      ) : state === "playing" ? (
        <Square className="h-3 w-3 fill-current" aria-hidden />
      ) : (
        <Volume2 className="h-3.5 w-3.5" aria-hidden />
      )}
      {label}
    </button>
  );
}
