"use client";

import { roomFetch } from "@/lib/bridge-session";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Lock, SendHorizontal } from "lucide-react";
import { BrandIcon } from "@/components/BrandMark";
import { Textarea } from "@/components/ui/textarea";
import { VoiceInputControl, type VoiceInputHandle } from "@/components/VoiceInputControl";
import { useBridgeLocale } from "@/components/i18n/BridgeLocaleProvider";
import type { IntakeMessage } from "@/lib/types";

export function IntakeChat({
  roomId,
  participantId,
  initialMessages,
  onUpdate,
}: {
  roomId: string;
  participantId: string;
  initialMessages: IntakeMessage[];
  onUpdate: () => Promise<void> | void;
}) {
  const { t } = useBridgeLocale();
  const [messages, setMessages] = useState<IntakeMessage[]>(initialMessages);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const startedRef = useRef(false);
  const voiceRef = useRef<VoiceInputHandle | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMessages(initialMessages);
  }, [initialMessages]);

  /**
   * Auto-scroll the message list to the bottom as new turns arrive (and while
   * the AI is "thinking"), so the user always sees the latest exchange without
   * having to manually scroll inside the chat box.
   */
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [messages, busy]);

  useEffect(() => {
    if (startedRef.current) return;
    if (messages.length > 0) return;
    startedRef.current = true;
    (async () => {
      try {
        setBusy(true);
        const res = await roomFetch(roomId, `/api/rooms/${encodeURIComponent(roomId)}/intake/start`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ participantId }),
        });
        const data = (await res.json()) as { error?: string };
        if (!res.ok) throw new Error(data.error ?? "Could not start intake.");
        await onUpdate();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not start.");
        startedRef.current = false;
      } finally {
        setBusy(false);
      }
    })();
  }, [messages.length, participantId, roomId, onUpdate]);

  async function send() {
    const text = input.trim();
    if (!text || busy) return;
    // Stop voice dictation and clear the draft optimistically so the textbox
    // empties the instant the user hits send — even while the AI is thinking.
    voiceRef.current?.stopAndReset();
    setInput("");
    setBusy(true);
    setError(null);

    // Submit the answer. Only restore the draft if THIS request failed —
    // never restore it just because a follow-up refresh hiccuped. Conflating
    // the two caused the input to re-fill with the previous answer after a
    // few turns whenever room polling had a transient error.
    let submitted = false;
    try {
      const res = await roomFetch(roomId, `/api/rooms/${encodeURIComponent(roomId)}/intake/respond`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ participantId, message: text }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Could not send.");
      submitted = true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not send.");
      setInput(text);
      setBusy(false);
      return;
    }

    try {
      if (submitted) await onUpdate();
    } catch {
      /* refresh errors are non-fatal: the message was accepted */
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="overflow-hidden rounded-xl border border-bridge-mist bg-white shadow-bridge">
      <header className="flex items-start gap-3 border-b border-bridge-mist px-5 py-4">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-bridge-sage text-white">
          <Lock className="h-4 w-4" aria-hidden />
        </span>
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-bridge-ink">{t.intakeChat.header}</h2>
          <p className="mt-0.5 text-xs leading-relaxed text-bridge-stone">{t.intakeChat.privacyNote}</p>
        </div>
      </header>

      <div
        ref={scrollRef}
        className="max-h-[55vh] min-h-[240px] space-y-3 overflow-y-auto bg-bridge-cream/60 px-4 py-5 sm:max-h-[460px] sm:px-5"
        aria-live="polite"
      >
        {messages.map((m) =>
          m.role === "assistant" ? (
            <div key={m.id} className="flex max-w-[88%] items-end gap-2">
              <BrandIcon className="h-7 w-7 rounded-full [&_svg]:h-4 [&_svg]:w-4" />
              <div dir="auto" className="whitespace-pre-wrap rounded-2xl rounded-bl-md border border-bridge-mist bg-white px-4 py-2.5 text-[0.9375rem] leading-relaxed text-bridge-ink shadow-sm rtl:rounded-bl-2xl rtl:rounded-br-md">
                {m.content}
              </div>
            </div>
          ) : (
            <div
              key={m.id}
              dir="auto"
              className="ms-auto w-fit max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-bridge-ink px-4 py-2.5 text-[0.9375rem] leading-relaxed text-white rtl:rounded-br-2xl rtl:rounded-bl-md"
            >
              {m.content}
            </div>
          )
        )}
        {busy && (
          <div className="flex items-center gap-2 text-xs text-bridge-stone">
            <span className="flex gap-1" aria-hidden>
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-bridge-stone/60 [animation-delay:-0.3s]" />
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-bridge-stone/60 [animation-delay:-0.15s]" />
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-bridge-stone/60" />
            </span>
            {t.intakeChat.thinking}
          </div>
        )}
      </div>

      <div className="border-t border-bridge-mist p-3 sm:p-4">
        {error && (
          <p className="mb-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">
            {error}
          </p>
        )}
        <div className="rounded-xl border border-bridge-mist bg-white transition-shadow focus-within:border-bridge-sage/60 focus-within:ring-2 focus-within:ring-bridge-sage/20">
          <Textarea
            className="min-h-[76px] resize-none border-0 bg-transparent shadow-none focus-visible:ring-0"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              // Chat-style: Enter sends, Shift+Enter adds a line. Skip while an
              // IME (Chinese/Japanese input) is composing.
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                if (!busy && input.trim()) void send();
              }
            }}
            dir={input ? "auto" : undefined}
            enterKeyHint="send"
            placeholder={t.intakeChat.placeholder}
            aria-label={t.intakeChat.placeholder}
            disabled={busy}
          />
          <div className="flex items-center justify-between gap-2 px-2 pb-2">
            <VoiceInputControl
              roomId={roomId}
              ref={voiceRef}
              value={input}
              onChange={setInput}
              disabled={busy}
              variant="button"
              compact
            />
            <Button type="button" size="sm" disabled={busy || !input.trim()} onClick={send}>
              {busy ? t.intakeChat.sending : t.intakeChat.send}
              <SendHorizontal className="rtl:rotate-180" aria-hidden />
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
