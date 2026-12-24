"use client";

import { useState } from "react";
import { CheckCircle2, ClipboardCheck, Loader2, Lock } from "lucide-react";
import { useBridgeLocale } from "@/components/i18n/BridgeLocaleProvider";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { roomFetch } from "@/lib/bridge-session";
import type { ClientPoint, GuideStage } from "@/lib/types";
import { cn } from "@/lib/utils";

/** One quiet line: where the conversation is on the way to a resolution. */
export function StageProgress({ stage }: { stage: GuideStage }) {
  const { t } = useBridgeLocale();
  const label = { 1: t.guide.stage1, 2: t.guide.stage2, 3: t.guide.stage3, 4: t.guide.stage4, 5: t.guide.stage5 }[stage];
  return (
    <div className="mx-auto w-full max-w-3xl" role="status" data-testid="stage" data-stage={stage}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
        <p className="font-medium text-bridge-ink">{label}</p>
        <p className="text-xs text-bridge-stone">{t.guide.stepOf.replace("{n}", String(stage))}</p>
      </div>
      <div className="mt-2 flex gap-1" aria-hidden>
        {[1, 2, 3, 4, 5].map((n) => (
          <span key={n} className={cn("h-1.5 flex-1 rounded-full", n <= stage ? "bg-bridge-sage" : "bg-bridge-mist")} />
        ))}
      </div>
    </div>
  );
}

export function AgreementPoints({
  roomId,
  points,
  professional,
  onChange,
}: {
  roomId: string;
  points: ClientPoint[];
  professional: boolean;
  onChange: () => Promise<void> | void;
}) {
  const { t } = useBridgeLocale();
  const p = t.points;
  return (
    <section className="rounded-xl border border-bridge-sage/30 bg-white p-4 shadow-bridge sm:p-5" data-testid="points">
      <h2 className="flex items-center gap-2 font-semibold text-bridge-ink">
        <ClipboardCheck className="h-5 w-5 text-bridge-sage" aria-hidden />
        {p.title}
      </h2>
      <p className="mt-2 flex gap-2 text-sm leading-relaxed text-bridge-stone">
        <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        {p.intro}
      </p>
      <ul className="mt-4 space-y-3">
        {points.map((point) => (
          <Point key={`${point.id}:${point.version}`} roomId={roomId} point={point} onChange={onChange} />
        ))}
      </ul>
      <p className="mt-4 text-xs text-bridge-stone">
        {p.notLegal} {professional && p.professional}
      </p>
    </section>
  );
}

function Point({ roomId, point, onChange }: { roomId: string; point: ClientPoint; onChange: () => Promise<void> | void }) {
  const { t } = useBridgeLocale();
  const p = t.points;
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(point.text);
  const [slip, setSlip] = useState(point.ifSlips ?? "");
  const [note, setNote] = useState<string | null>(null);
  const [vague, setVague] = useState(false);

  async function send(body: Record<string, unknown>) {
    setBusy(true);
    setNote(null);
    try {
      const res = await roomFetch(roomId, `/api/rooms/${encodeURIComponent(roomId)}/points`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pointId: point.id, version: point.version, ...body }),
      });
      const j = (await res.json().catch(() => ({}))) as { ok?: boolean; problem?: "vague" | "hostile"; code?: string };
      if (j.code === "CHANGED") {
        await onChange();
        setNote(p.stale);
      } else if (j.problem) {
        setVague(j.problem === "vague");
        setNote(j.problem === "vague" ? p.vague : p.hostile);
      } else if (!res.ok) {
        setNote(t.panels.error);
      } else {
        setAsking(false);
        setEditing(false);
        await onChange();
      }
    } catch {
      setNote(t.panels.error);
    } finally {
      setBusy(false);
    }
  }

  const status = point.status === "final" ? p.final : point.status === "open" ? p.open : p.waiting;
  const answering = !point.myAnswer || asking;

  return (
    <li className={cn("rounded-lg border p-4", point.status === "final" ? "border-bridge-sage/40 bg-bridge-honey" : "border-bridge-mist")} data-testid="point">
      {editing ? (
        <div className="space-y-3">
          <label className="block text-sm font-medium text-bridge-ink">
            {p.textLabel}
            <Textarea className="mt-1 min-h-[72px] bg-white" dir="auto" maxLength={400} value={text} onChange={(e) => { setText(e.target.value); setVague(false); }} />
          </label>
          <label className="block text-sm font-medium text-bridge-ink">
            {p.slipLabel}
            <Textarea className="mt-1 min-h-[56px] bg-white" dir="auto" maxLength={400} value={slip} onChange={(e) => setSlip(e.target.value)} />
          </label>
        </div>
      ) : (
        <>
          <p className="text-[0.9375rem] leading-relaxed text-bridge-ink" dir="auto">{point.text}</p>
          {point.ifSlips && (
            <p className="mt-1 text-sm text-bridge-stone">
              {p.ifSlips} <bdi>{point.ifSlips}</bdi>
            </p>
          )}
        </>
      )}

      {note && <p role="alert" className="mt-2 text-sm text-amber-900">{note}</p>}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {editing ? (
          <>
            <Button type="button" size="sm" disabled={busy || !text.trim()} onClick={() => void send({ action: "edit", text, ifSlips: slip, anyway: vague })}>
              {busy && <Loader2 className="animate-spin" aria-hidden />}
              {vague ? p.saveAnyway : p.save}
            </Button>
            <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => { setEditing(false); setNote(null); setVague(false); }}>
              {p.cancel}
            </Button>
          </>
        ) : answering ? (
          <>
            <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => void send({ action: "accept" })}>{p.accept}</Button>
            <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => setEditing(true)}>{p.edit}</Button>
            <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => void send({ action: "decline" })}>{p.decline}</Button>
          </>
        ) : (
          <>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-bridge-sand px-2.5 py-1 text-xs font-medium text-bridge-ink">
              {point.status === "final" && <CheckCircle2 className="h-3.5 w-3.5 text-bridge-sage" aria-hidden />}
              {status}
            </span>
            <span className="text-xs text-bridge-stone">{point.myAnswer === "accept" ? p.youAccepted : p.youDeclined}</span>
            <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => setAsking(true)}>{p.changeAnswer}</Button>
          </>
        )}
      </div>
      {point.changed && !editing && <p className="mt-2 text-xs text-bridge-stone">{p.changed}</p>}
    </li>
  );
}
