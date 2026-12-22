"use client";

import { roomFetch } from "@/lib/bridge-session";
import { AlertTriangle, Compass, Lock, Pencil, SendHorizontal, Sparkles } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Textarea } from "@/components/ui/textarea";
import { useRoomUiStore } from "@/stores/room-ui-store";
import type { MessageAnalysis, RealityCheckResult, TranslationMode } from "@/lib/types";
import { TranslationModeSelector } from "./TranslationModeSelector";
import { VoiceInputControl, type VoiceInputHandle } from "./VoiceInputControl";
import { useBridgeLocale } from "@/components/i18n/BridgeLocaleProvider";

type PreviewData = {
  /** The exact raw draft text the preview was computed for. */
  originalDraft: string;
  /** Mediator's rewrite (initially). Becomes the editable text. */
  mediated: string;
  /** Bridge's untouched proposal, kept so the server can tell "sent as-is" from "edited". */
  proposed: string;
  detectedIntent?: string;
  escalationRisk?: number;
  analysis?: MessageAnalysis;
};

export function PrivateComposer({
  roomId,
  participantId,
  disabled,
  messageBlocked,
  onMessageBlocked,
  onSent,
  guidance,
}: {
  /** Bridge's latest question for this person, and a hint only they see. */
  guidance?: { question: string; hint?: string };
  roomId: string;
  participantId: string;
  disabled?: boolean;
  /** At free message cap */
  messageBlocked?: boolean;
  onMessageBlocked?: () => void;
  onSent: () => Promise<void> | void;
}) {
  const { t } = useBridgeLocale();
  const draft = useRoomUiStore((s) => s.draft);
  const setDraft = useRoomUiStore((s) => s.setDraft);
  const translationMode = useRoomUiStore((s) => s.translationMode);
  const setTranslationMode = useRoomUiStore((s) => s.setTranslationMode);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reality, setReality] = useState<RealityCheckResult | null>(null);
  const [preview, setPreview] = useState<PreviewData | null>(null);
  /** Non-blocking coach notes returned alongside a preview. */
  const [notes, setNotes] = useState<RealityCheckResult["flags"]>([]);
  const [editingPreview, setEditingPreview] = useState(false);
  const voiceRef = useRef<VoiceInputHandle | null>(null);

  async function quickRewrite(kind: "clearer" | "gentler" | "deeper") {
    setBusy(true);
    setError(null);
    try {
      const res = await roomFetch(roomId, `/api/rooms/${encodeURIComponent(roomId)}/rewrite`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ participantId, draft, kind }),
      });
      const data = (await res.json()) as { error?: string; draft?: string };
      if (!res.ok) throw new Error(data.error ?? t.panels.error);
      if (data.draft) setDraft(data.draft);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Rewrite failed.");
    } finally {
      setBusy(false);
    }
  }

  /**
   * First phase: ask the server to mediate but NOT persist. Returns the
   * mediated text + analysis so the sender can review before commit.
   * Reality-check and safety gates still fire here.
   */
  async function requestPreview(confirmDespiteReality: boolean) {
    const text = draft.trim();
    if (!text || busy || disabled || messageBlocked) return;
    voiceRef.current?.stopAndReset();
    setBusy(true);
    setError(null);
    try {
      const res = await roomFetch(roomId, `/api/rooms/${encodeURIComponent(roomId)}/message`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          participantId,
          content: text,
          translationMode,
          confirmDespiteReality,
          skipRealityCheck: false,
          preview: true,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        code?: string;
        limitReached?: boolean;
        phase?: string;
        realityCheck?: RealityCheckResult;
        ok?: boolean;
        safety?: { userMessage?: string };
        preview?: {
          mediated: string;
          detectedIntent?: string;
          escalationRisk?: number;
          analysis?: MessageAnalysis;
        };
      };
      if (res.status === 402 && data.code === "MESSAGE_LIMIT") {
        onMessageBlocked?.();
        setError(t.composer.messageBlocked);
        return;
      }
      if (!res.ok) throw new Error(data.error ?? t.panels.error);

      if (data.ok === false && data.phase === "safety") {
        setError(data.safety?.userMessage || t.support.emergency);
        // Shows the private support card, if one applies.
        await onSent();
        return;
      }

      if (data.phase === "reality_check" && data.realityCheck) {
        setReality(data.realityCheck);
        return;
      }

      if (data.phase === "preview" && data.preview) {
        setReality(null);
        setNotes(data.realityCheck?.hasConcern ? data.realityCheck.flags : []);
        setPreview({
          originalDraft: text,
          mediated: data.preview.mediated,
          proposed: data.preview.mediated,
          detectedIntent: data.preview.detectedIntent,
          escalationRisk: data.preview.escalationRisk,
          analysis: data.preview.analysis,
        });
        setEditingPreview(false);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : t.panels.error);
    } finally {
      setBusy(false);
    }
  }

  /**
   * Second phase: commit the previewed (optionally edited) message. The
   * raw "sender_original" delivery mode is intentionally not exposed in
   * the UI — the whole product promise is that the other side sees the
   * mediated version, not the sender's raw wording.
   */
  async function commit(mode: "mediated" | "mediated_edited" | "sender_original") {
    if (!preview || busy) return;
    const raw = preview.originalDraft;
    const outgoing =
      mode === "sender_original" ? raw : preview.mediated.trim() || raw;

    setBusy(true);
    setError(null);
    try {
      const res = await roomFetch(roomId, `/api/rooms/${encodeURIComponent(roomId)}/message`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          participantId,
          content: raw,
          translationMode,
          // Reality check already cleared in the preview step. Safety still runs.
          skipRealityCheck: true,
          confirmDespiteReality: true,
          overrideMediated: outgoing,
          deliveryMode: mode,
          // Only forward mediator analysis when the user is keeping the mediated
          // text (possibly with edits). Sending original means no mediator analysis.
          analysis: mode === "sender_original" ? undefined : preview.analysis,
          detectedIntent: mode === "sender_original" ? undefined : preview.detectedIntent,
          escalationRisk: mode === "sender_original" ? undefined : preview.escalationRisk,
          proposedMediated: preview.proposed,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        ok?: boolean;
        phase?: string;
        safety?: { userMessage?: string };
      };
      if (!res.ok) throw new Error(data.error ?? t.panels.error);
      if (data.ok === false && data.phase === "safety") {
        setError(data.safety?.userMessage ?? "Safety pause — please revise or seek human support.");
        return;
      }
      setPreview(null);
      setEditingPreview(false);
      setDraft("");
      await onSent();
    } catch (e) {
      setError(e instanceof Error ? e.message : t.panels.error);
    } finally {
      setBusy(false);
    }
  }

  function cancelPreview() {
    if (preview) {
      // Abandoning a proposal is a signal too; fire and forget.
      void roomFetch(roomId, `/api/rooms/${encodeURIComponent(roomId)}/feedback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ participantId, type: "rewrite_discarded", proposed: preview.proposed, mode: translationMode }),
      }).catch(() => undefined);
    }
    setPreview(null);
    setEditingPreview(false);
  }

  const inputLocked = busy || disabled || messageBlocked || Boolean(preview);
  const helperBtn =
    "rounded-full border border-bridge-mist bg-white px-3 py-1 text-xs font-medium text-bridge-ink transition-colors hover:border-bridge-sage/50 hover:bg-bridge-honey hover:text-bridge-sage disabled:pointer-events-none disabled:opacity-40";

  return (
    <section className="overflow-hidden rounded-xl border border-bridge-mist bg-white shadow-bridge">
      <header className="flex items-start gap-3 border-b border-bridge-mist px-5 py-3.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-bridge-sage text-white">
          <Lock className="h-3.5 w-3.5" aria-hidden />
        </span>
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-bridge-ink">{t.composer.header}</h2>
          <p className="mt-0.5 text-xs leading-relaxed text-bridge-stone">{t.composer.blurb}</p>
        </div>
      </header>

      <div className="space-y-4 p-4 sm:p-5">
        {guidance && !preview && (
          <div className="rounded-xl border border-bridge-sage/30 bg-bridge-honey px-4 py-3" role="note">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-bridge-sage">
              <Compass className="h-3.5 w-3.5" aria-hidden />
              {t.guide.askingYou}
            </p>
            <p className="mt-1 text-sm leading-relaxed text-bridge-ink" dir="auto">
              {guidance.question}
            </p>
            {guidance.hint && (
              <p className="mt-2 border-t border-bridge-sage/20 pt-2 text-xs leading-relaxed text-bridge-stone" dir="auto">
                <span className="font-semibold text-bridge-sage">{t.guide.hintLabel}: </span>
                {guidance.hint}
              </p>
            )}
          </div>
        )}

        <TranslationModeSelector
          value={translationMode as TranslationMode}
          onChange={(m) => setTranslationMode(m)}
          disabled={busy || disabled}
        />

        {messageBlocked && (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950" role="alert">
            {t.composer.messageBlocked}
          </p>
        )}

        <div
          className={cn(
            "rounded-xl border border-bridge-mist bg-white transition-shadow focus-within:border-bridge-sage/60 focus-within:ring-2 focus-within:ring-bridge-sage/20",
            preview && "bg-bridge-cream/60"
          )}
        >
          <Textarea
            className="min-h-[120px] resize-none border-0 bg-transparent shadow-none focus-visible:ring-0"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              // Longer, considered messages: plain Enter is a new line,
              // Ctrl/Cmd+Enter asks for the rewrite preview.
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !busy && draft.trim()) {
                e.preventDefault();
                void requestPreview(false);
              }
            }}
            dir={draft ? "auto" : undefined}
            placeholder={guidance ? t.guide.answerPlaceholder : t.composer.draftPlaceholder}
            aria-label={t.composer.draftPlaceholder}
            disabled={inputLocked}
          />
          {!preview && (
            <div className="flex items-center justify-between gap-2 px-2 pb-2">
              <VoiceInputControl
                roomId={roomId}
                ref={voiceRef}
                value={draft}
                onChange={setDraft}
                disabled={inputLocked}
                variant="button"
                compact
              />
              <Button
                type="button"
                size="sm"
                disabled={busy || disabled || !draft.trim()}
                onClick={() => void requestPreview(false)}
                title="Ctrl + Enter"
              >
                {busy ? t.composer.sending : t.composer.send}
                <Sparkles aria-hidden />
              </Button>
            </div>
          )}
        </div>

        {!preview && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-bridge-stone">{t.composer.fairnessHelpers}</span>
            <button
              type="button"
              className={helperBtn}
              disabled={busy || disabled || !draft.trim()}
              onClick={() => void quickRewrite("clearer")}
            >
              {t.composer.sayMoreClearly}
            </button>
            <button
              type="button"
              className={helperBtn}
              disabled={busy || disabled || !draft.trim()}
              onClick={() => void quickRewrite("gentler")}
            >
              {t.composer.sayMoreGently}
            </button>
            <button
              type="button"
              className={helperBtn}
              disabled={busy || disabled || !draft.trim()}
              onClick={() => void quickRewrite("deeper")}
            >
              {t.composer.sayWhatIMean}
            </button>
          </div>
        )}

        {reality && reality.hasConcern && !preview && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-bridge-ink" role="status">
            <p className="flex items-center gap-2 font-semibold text-amber-950">
              <AlertTriangle className="h-4 w-4" aria-hidden />
              {t.composer.realityHeader}
            </p>
            <ul className="mt-2 space-y-1.5">
              {reality.flags.map((f) => (
                <li key={f.title}>
                  <span className="font-medium">{f.title}</span>
                  <span className="text-bridge-stone"> — {f.body}</span>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button type="button" size="sm" disabled={busy} onClick={() => void quickRewrite("clearer")}>
                {t.composer.reviseWithFairness}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={busy}
                onClick={() => void quickRewrite("deeper")}
              >
                {t.composer.addEvidence}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={() => void requestPreview(true)}
              >
                {t.composer.sendAsIs}
              </Button>
            </div>
          </div>
        )}

        {preview && (
          <div className="space-y-3 rounded-xl border border-bridge-sage/30 bg-bridge-honey p-4 text-sm text-bridge-ink">
            <div>
              <p className="flex items-center gap-2 font-semibold text-bridge-ink">
                <Sparkles className="h-4 w-4 text-bridge-sage" aria-hidden />
                {t.composer.previewHeader}
              </p>
              <p className="mt-1 text-sm leading-relaxed text-bridge-stone">{t.composer.previewBlurb}</p>
            </div>

            <div className="rounded-lg border border-bridge-sage/30 bg-white p-4 shadow-sm">
              <p className="text-xs font-semibold text-bridge-sage">{t.composer.mediatedLabel}</p>
              {editingPreview ? (
                <Textarea
                  className="mt-2 min-h-[120px]"
                  value={preview.mediated}
                  onChange={(e) => setPreview((p) => (p ? { ...p, mediated: e.target.value } : p))}
                  disabled={busy}
                />
              ) : (
                <p dir="auto" className="mt-1.5 whitespace-pre-wrap text-[0.9375rem] leading-relaxed text-bridge-ink">
                  {preview.mediated}
                </p>
              )}

              {notes.length > 0 && (
                <ul className="mt-3 space-y-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
                  {notes.map((n, i) => (
                    <li key={i}>
                      <span className="font-medium">{n.title}</span>
                      {n.body ? <> — {n.body}</> : null}
                    </li>
                  ))}
                </ul>
              )}

              {(preview.detectedIntent || typeof preview.escalationRisk === "number") && (
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t border-bridge-mist pt-2 text-xs text-bridge-stone">
                  {preview.detectedIntent && (
                    <span>
                      <span className="font-medium text-bridge-ink">{t.composer.intentLabel}:</span>{" "}
                      {preview.detectedIntent}
                    </span>
                  )}
                  {typeof preview.escalationRisk === "number" && (
                    <span>
                      <span className="font-medium text-bridge-ink">{t.composer.intensityLabel}:</span>{" "}
                      {preview.escalationRisk}/10
                    </span>
                  )}
                </div>
              )}
            </div>

            <details className="group rounded-lg border border-bridge-mist bg-white/70 px-3 py-2">
              <summary className="cursor-pointer select-none text-xs font-medium text-bridge-stone">
                {t.composer.yourDraftLabel}
              </summary>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-bridge-stone">
                {preview.originalDraft}
              </p>
            </details>

            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="brand"
                disabled={busy}
                onClick={() => void commit(editingPreview ? "mediated_edited" : "mediated")}
              >
                <SendHorizontal className="rtl:rotate-180" aria-hidden />
                {busy ? t.composer.sending : t.composer.sendMediated}
              </Button>
              {!editingPreview && (
                <Button
                  type="button"
                  variant="secondary"
                  disabled={busy}
                  onClick={() => setEditingPreview(true)}
                >
                  <Pencil aria-hidden />
                  {t.composer.editMediated}
                </Button>
              )}
              <Button type="button" variant="ghost" disabled={busy} onClick={cancelPreview}>
                {t.composer.cancelPreview}
              </Button>
            </div>
          </div>
        )}

        {error && (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">
            {error}
          </p>
        )}
      </div>
    </section>
  );
}
