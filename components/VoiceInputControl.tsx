"use client";

import { Loader2, Mic, Square } from "lucide-react";
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { useVoiceDictation } from "@/hooks/useVoiceDictation";
import { canRecordAudio, useVoiceRecorder } from "@/hooks/useVoiceRecorder";
import { useBridgeLocale } from "@/components/i18n/BridgeLocaleProvider";
import type { Locale } from "@/lib/i18n/types";
import { cn } from "@/lib/utils";

/**
 * BCP-47 tags for the browser SpeechRecognition fallback. Without this the
 * recognizer defaults to en-US and prints phonetic-English for other languages.
 */
const LOCALE_TO_BCP47: Record<Locale, string> = {
  en: "en-US",
  fr: "fr-FR",
  es: "es-ES",
  he: "he-IL",
  ar: "ar-SA",
  ja: "ja-JP",
  zh: "zh-CN",
};

type Props = {
  /** Room whose transcription endpoint (and AI budget) this uses. */
  roomId: string;
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
  className?: string;
  /** Shorter label for tight layouts */
  compact?: boolean;
  /**
   * "panel" = mic in its own boxed area with a status line (original layout).
   * "button" = just a round mic button for a composer toolbar; status text
   * appears next to it only while recording, transcribing or on error.
   */
  variant?: "panel" | "button";
};

/**
 * Imperative handle exposed to callers (composer, intake) so they can stop
 * voice input and drop any pending transcript before clearing the draft.
 * Without this, a late result would restore the just-sent text.
 */
export type VoiceInputHandle = {
  stopAndReset: () => void;
};

function formatElapsed(ms: number): string {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/**
 * Speak-to-text control. Primary path: record, then transcribe on the server
 * (works in every modern browser, accurate in all 7 languages). Fallback: the
 * browser's own SpeechRecognition, used only when recording isn't possible or
 * the server has no AI configured. Either way the text is appended to the
 * field, where the person can edit it; nothing is sent to anyone.
 */
export const VoiceInputControl = forwardRef<VoiceInputHandle, Props>(function VoiceInputControl(
  { roomId, value, onChange, disabled, className, compact, variant = "panel" },
  ref
) {
  const { t, locale } = useBridgeLocale();
  const v = t.voice;

  // Resolved after mount (MediaRecorder doesn't exist during SSR).
  const [mode, setMode] = useState<"pending" | "recorder" | "browser">("pending");

  const valueRef = useRef(value);
  valueRef.current = value;
  const appendText = useCallback(
    (text: string) => {
      const base = valueRef.current.trimEnd();
      onChange(base ? `${base} ${text}` : text);
    },
    [onChange]
  );

  const recorder = useVoiceRecorder({ roomId, onText: appendText });
  const dictation = useVoiceDictation({
    onText: onChange,
    lang: LOCALE_TO_BCP47[locale] ?? "en-US",
  });
  const { error: recorderError, setError: setRecorderError, cancel: cancelRecording } = recorder;
  const { supported: dictationSupported, stop: stopDictation } = dictation;

  useEffect(() => {
    setMode(canRecordAudio() ? "recorder" : "browser");
  }, []);

  // No AI on the server: switch to browser recognition for the rest of the visit.
  useEffect(() => {
    if (recorderError === "unavailable" && dictationSupported) {
      setMode("browser");
      setRecorderError(null);
    }
  }, [recorderError, dictationSupported, setRecorderError]);

  useImperativeHandle(
    ref,
    () => ({
      stopAndReset: () => {
        cancelRecording();
        stopDictation();
      },
    }),
    [cancelRecording, stopDictation]
  );

  const useRecorder = mode === "recorder";
  const supported = useRecorder || (mode === "browser" && dictation.supported);
  const recording = useRecorder ? recorder.phase === "recording" : dictation.listening;
  const transcribing = useRecorder && recorder.phase === "transcribing";

  const errorText = useRecorder
    ? recorder.error === "permission"
      ? v.errPermission
      : recorder.error === "too_long"
        ? v.errTooLong
        : recorder.error === "empty"
          ? v.errEmpty
          : recorder.error
            ? v.errFailed
            : null
    : dictation.voiceError;

  function toggle() {
    if (useRecorder) {
      if (recorder.phase === "recording") recorder.stop();
      else if (recorder.phase === "idle") void recorder.start();
      return;
    }
    dictation.setVoiceError(null);
    if (dictation.listening) dictation.stop();
    else dictation.start(value);
  }

  if (variant === "button") {
    const status =
      mode !== "pending" && !supported
        ? v.unsupported
        : transcribing
          ? v.transcribing
          : recording
            ? `${v.recordingShort}${useRecorder ? ` ${formatElapsed(recorder.elapsedMs)}` : ""}`
            : null;
    return (
      <div className={cn("flex min-w-0 items-center gap-2", className)}>
        <button
          type="button"
          className={cn(
            "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bridge-sage disabled:pointer-events-none disabled:opacity-40",
            recording
              ? "bg-red-600 text-white hover:bg-red-700"
              : "text-bridge-stone hover:bg-bridge-sand hover:text-bridge-ink"
          )}
          disabled={disabled || !supported || transcribing}
          onClick={toggle}
          title={recording ? v.stopTitle : v.startTitle}
          aria-label={recording ? v.stopTitle : v.startTitle}
          aria-pressed={recording}
        >
          {transcribing ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          ) : recording ? (
            <Square className="h-3.5 w-3.5 fill-current" aria-hidden />
          ) : (
            <Mic className="h-[18px] w-[18px]" aria-hidden />
          )}
        </button>
        <span
          className={cn(
            "min-w-0 truncate text-xs tabular-nums",
            errorText ? "text-red-700" : recording ? "font-medium text-red-700" : "text-bridge-stone"
          )}
          aria-live="polite"
        >
          {errorText ?? status ?? ""}
        </span>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex flex-col gap-2 rounded-xl border border-bridge-mist bg-bridge-sand/60 p-3 sm:p-4",
        className
      )}
    >
      <div className="flex items-center gap-3">
        <Button
          type="button"
          variant={recording ? "default" : "secondary"}
          size="lg"
          className={cn(
            "h-12 w-12 shrink-0 rounded-full p-0 shadow-sm",
            recording && "animate-pulse bg-bridge-sage text-white hover:bg-bridge-sage/90"
          )}
          disabled={disabled || !supported || transcribing}
          onClick={toggle}
          title={recording ? v.stopTitle : v.startTitle}
          aria-label={recording ? v.stopTitle : v.startTitle}
          aria-pressed={recording}
        >
          {transcribing ? (
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
          ) : recording ? (
            <Square className="h-4 w-4 fill-current" aria-hidden />
          ) : (
            <Mic className="h-5 w-5" aria-hidden />
          )}
        </Button>
        <div className="min-w-0 flex-1 text-xs leading-snug text-bridge-ink" aria-live="polite">
          {mode !== "pending" && !supported ? (
            <span className="text-bridge-warn">{v.unsupported}</span>
          ) : transcribing ? (
            <span className="font-medium">{v.transcribing}</span>
          ) : recording ? (
            <span className="font-medium">
              {compact ? v.recordingShort : v.recording}
              {useRecorder && (
                <span className="ms-2 tabular-nums text-bridge-clay">
                  {formatElapsed(recorder.elapsedMs)}
                </span>
              )}
            </span>
          ) : (
            <span>{compact ? v.idleShort : v.idle}</span>
          )}
        </div>
      </div>
      {errorText && <p className="text-xs text-red-700">{errorText}</p>}
    </div>
  );
});
