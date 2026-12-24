"use client";

import { useState } from "react";
import { CalendarPlus, HeartHandshake, Loader2, Star } from "lucide-react";
import { useBridgeLocale } from "@/components/i18n/BridgeLocaleProvider";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { roomFetch } from "@/lib/bridge-session";
import { localeToHtmlLang } from "@/lib/i18n";
import type { ClientPoint, FollowUpOutcome, ParticipantFeedback, PointCheck } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * Shown under the session summary: a private star rating, the scheduled
 * follow-up check-in (with a calendar reminder), and — once it is due —
 * the "how are things now?" question.
 */
export function SessionFeedback({
  roomId,
  roomTitle,
  participantId,
  initial,
  followUpDueAt,
  points,
  onReopened,
}: {
  roomId: string;
  roomTitle: string;
  participantId: string;
  initial: ParticipantFeedback;
  followUpDueAt?: string;
  /** What everyone agreed on. */
  points: ClientPoint[];
  onReopened: () => Promise<void> | void;
}) {
  const { t, locale } = useBridgeLocale();
  const f = t.feedback;
  const [mine, setMine] = useState<ParticipantFeedback>(initial);
  const [stars, setStars] = useState(initial.sessionStars ?? 0);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState("");
  const [outcome, setOutcome] = useState<FollowUpOutcome | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<"rating" | "followup" | "reopen" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const due = followUpDueAt ? new Date(followUpDueAt) : undefined;
  const followUpOpen = Boolean(due && Date.now() >= due.getTime());

  const missed = points.filter((p) => mine.points?.[p.id] === "partly" || mine.points?.[p.id] === "no").map((p) => p.id);

  async function reopen() {
    setBusy("reopen");
    setError(null);
    try {
      const res = await roomFetch(roomId, `/api/rooms/${encodeURIComponent(roomId)}/reopen`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pointIds: missed }),
      });
      if (!res.ok) throw new Error();
      await onReopened();
    } catch {
      setError(t.panels.error);
    } finally {
      setBusy(null);
    }
  }

  async function send(kind: "rating" | "followup", payload: Record<string, unknown>) {
    setBusy(kind);
    setError(null);
    try {
      const res = await roomFetch(roomId, `/api/rooms/${encodeURIComponent(roomId)}/feedback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ participantId, ...payload }),
      });
      const data = (await res.json()) as { myFeedback?: ParticipantFeedback; error?: string };
      if (!res.ok || !data.myFeedback) throw new Error(data.error ?? t.panels.error);
      setMine(data.myFeedback);
    } catch (e) {
      setError(e instanceof Error ? e.message : t.panels.error);
    } finally {
      setBusy(null);
    }
  }

  function downloadReminder() {
    if (!due) return;
    const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
    const url = `${window.location.origin}/room/${encodeURIComponent(roomId)}`;
    const esc = (s: string) => s.replace(/[\\,;]/g, (c) => `\\${c}`).replace(/\n/g, "\\n");
    const ics = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Bridge//Follow-up//EN",
      "BEGIN:VEVENT",
      `UID:${roomId}-followup@bridge`,
      `DTSTAMP:${stamp(new Date())}`,
      `DTSTART:${stamp(due)}`,
      `DTEND:${stamp(new Date(due.getTime() + 15 * 60_000))}`,
      `SUMMARY:${esc(f.calendarTitle.replace("{room}", roomTitle))}`,
      `DESCRIPTION:${esc(`${f.calendarBody} ${url}`)}`,
      `URL:${url}`,
      "BEGIN:VALARM",
      "TRIGGER:PT0M",
      "ACTION:DISPLAY",
      `DESCRIPTION:${esc(f.calendarTitle.replace("{room}", roomTitle))}`,
      "END:VALARM",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
    a.download = "bridge-check-in.ics";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const dateLabel = due?.toLocaleDateString(localeToHtmlLang(locale), { weekday: "long", month: "long", day: "numeric" });

  return (
    <div className="space-y-4">
      {/* Follow-up check-in — the most important signal once it's due. */}
      {followUpOpen && (
        <section className="rounded-xl border border-bridge-sage/30 bg-bridge-honey p-5">
          <h3 className="flex items-center gap-2 text-base font-semibold text-bridge-ink">
            <HeartHandshake className="h-5 w-5 text-bridge-sage" aria-hidden />
            {f.followUpTitle}
          </h3>
          {points.length > 0 && (
            <div className="mt-3 space-y-3" data-testid="point-checks">
              <p className="text-sm font-medium text-bridge-ink">{f.pointsTitle}</p>
              {points.map((p) => (
                <div key={p.id} className="rounded-lg border border-bridge-mist bg-white p-3">
                  <p className="text-sm leading-relaxed text-bridge-ink" dir="auto" id={`check-${p.id}`}>{p.text}</p>
                  <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-labelledby={`check-${p.id}`}>
                    {([["yes", f.pointYes], ["partly", f.pointPartly], ["no", f.pointNo]] as [PointCheck, string][]).map(([value, label]) => (
                      <button
                        key={value}
                        type="button"
                        role="radio"
                        aria-checked={mine.points?.[p.id] === value}
                        disabled={busy !== null}
                        onClick={() => void send("followup", { type: "point_check", pointId: p.id, happened: value })}
                        className={cn(
                          "rounded-full border px-4 py-1.5 text-sm font-medium transition-colors",
                          mine.points?.[p.id] === value
                            ? "border-bridge-ink bg-bridge-ink text-white"
                            : "border-bridge-mist bg-white text-bridge-ink hover:border-bridge-sage/50"
                        )}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
              {missed.length > 0 && (
                <div className="space-y-2">
                  <p className="text-sm text-bridge-stone">{f.reopenBody}</p>
                  <Button type="button" variant="secondary" disabled={busy !== null} onClick={() => void reopen()}>
                    {busy === "reopen" && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
                    {f.reopenButton}
                  </Button>
                </div>
              )}
            </div>
          )}
          {mine.followUp ? (
            <p className="mt-2 text-sm leading-relaxed text-bridge-stone" role="status">
              {mine.followUp.outcome === "worse" ? f.followUpWorse : f.followUpThanks}
            </p>
          ) : (
            <>
              <p className="mt-1 text-sm text-bridge-stone">{f.followUpBody}</p>
              <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label={f.followUpTitle}>
                {(["better", "same", "worse"] as const).map((o) => (
                  <button
                    key={o}
                    type="button"
                    role="radio"
                    aria-checked={outcome === o}
                    onClick={() => setOutcome(o)}
                    className={cn(
                      "rounded-full border px-4 py-1.5 text-sm font-medium transition-colors",
                      outcome === o
                        ? "border-bridge-ink bg-bridge-ink text-white"
                        : "border-bridge-mist bg-white text-bridge-ink hover:border-bridge-sage/50"
                    )}
                  >
                    {f[o]}
                  </button>
                ))}
              </div>
              {outcome && (
                <div className="mt-3 space-y-2">
                  <Textarea
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder={f.followUpNotePlaceholder}
                    maxLength={1000}
                    className="min-h-[72px] bg-white"
                    dir={note ? "auto" : undefined}
                  />
                  <Button
                    type="button"
                    variant="brand"
                    disabled={busy !== null}
                    onClick={() => void send("followup", { type: "follow_up", outcome, note })}
                  >
                    {busy === "followup" && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
                    {busy === "followup" ? f.sending : f.submit}
                  </Button>
                </div>
              )}
            </>
          )}
        </section>
      )}

      <section className="rounded-xl border border-bridge-mist bg-white p-5 shadow-bridge">
        <h3 className="text-sm font-semibold text-bridge-ink">{f.sessionTitle}</h3>
        {mine.sessionStars ? (
          <p className="mt-2 text-sm text-bridge-stone" role="status">
            {f.sessionThanks}
          </p>
        ) : (
          <>
            <div className="mt-2 flex gap-1" role="radiogroup" aria-label={f.sessionTitle} onMouseLeave={() => setHover(0)}>
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={stars === n}
                  aria-label={f.starLabel.replace("{n}", String(n))}
                  onMouseEnter={() => setHover(n)}
                  onClick={() => setStars(n)}
                  className="rounded p-0.5 text-amber-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bridge-sage"
                >
                  <Star className={cn("h-7 w-7", (hover || stars) >= n ? "fill-current" : "fill-none text-bridge-mist")} aria-hidden />
                </button>
              ))}
            </div>
            {stars > 0 && (
              <div className="mt-3 space-y-2">
                <Textarea
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder={f.commentPlaceholder}
                  maxLength={1000}
                  className="min-h-[72px]"
                  dir={comment ? "auto" : undefined}
                />
                <Button type="button" disabled={busy !== null} onClick={() => void send("rating", { type: "session_rating", stars, comment })}>
                  {busy === "rating" && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
                  {busy === "rating" ? f.sending : f.submit}
                </Button>
              </div>
            )}
          </>
        )}
        <p className="mt-3 text-xs text-bridge-stone">{f.privateNote}</p>
      </section>

      {!followUpOpen && due && (
        <section className="flex flex-col gap-3 rounded-xl border border-dashed border-bridge-mist bg-white/60 p-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex gap-2 text-sm leading-relaxed text-bridge-stone">
            <HeartHandshake className="mt-0.5 h-4 w-4 shrink-0 text-bridge-sage" aria-hidden />
            {f.followUpScheduled.replace("{date}", dateLabel ?? "")}
          </p>
          <Button type="button" variant="secondary" size="sm" className="shrink-0" onClick={downloadReminder}>
            <CalendarPlus className="h-4 w-4" aria-hidden />
            {f.addToCalendar}
          </Button>
        </section>
      )}

      {error && (
        <p className="text-sm text-red-700" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
