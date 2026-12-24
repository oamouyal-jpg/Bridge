"use client";

import { CheckCircle2, Circle, Loader2, LogOut, MessagesSquare, UserPlus } from "lucide-react";
import { useState } from "react";
import { ShareInviteLinks } from "@/components/ShareInviteLinks";
import { useBridgeLocale } from "@/components/i18n/BridgeLocaleProvider";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { Room } from "@/lib/types";

export type Seat = { id: string; displayName: string; intakeCompleted: boolean; left: boolean };

/**
 * After the private chat and before the shared conversation: who is here, the
 * invite while seats are free, and the start button once enough people are ready.
 */
export function WaitingRoom({
  room,
  seats,
  myId,
  readyCount,
  canBegin,
  hostName,
  onBegin,
}: {
  room: Room;
  seats: Seat[];
  myId: string;
  readyCount: number;
  canBegin: boolean;
  hostName?: string;
  onBegin: () => Promise<void>;
}) {
  const { t } = useBridgeLocale();
  const w = t.room.waiting;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cap = room.maxParticipants ?? 2;
  const enough = readyCount >= 2;
  const freeSeats = Math.max(0, cap - seats.length);
  const allHereReady = seats.every((s) => s.left || s.intakeCompleted);
  const settled = allHereReady && freeSeats === 0;

  async function begin() {
    setBusy(true);
    setError(null);
    try {
      await onBegin();
    } catch {
      setError(t.panels.error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4 px-4 py-8 sm:px-6" data-testid="waiting-room">
      <Card className="shadow-bridge-lift">
        <CardContent className="space-y-5 p-6 text-sm leading-relaxed text-bridge-stone sm:p-8">
          <div className="space-y-2">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-bridge-honey text-bridge-sage">
              {enough ? <MessagesSquare className="h-5 w-5" aria-hidden /> : <CheckCircle2 className="h-5 w-5" aria-hidden />}
            </span>
            <h2 className="text-lg font-semibold text-bridge-ink">{enough ? w.readyTitle : w.title}</h2>
            <p>{enough ? (settled ? w.readyAll : w.readySome) : w.body}</p>
          </div>

          <div>
            <h3 className="text-xs font-semibold text-bridge-ink">{w.who}</h3>
            <ul className="mt-2 divide-y divide-bridge-mist rounded-lg border border-bridge-mist bg-white" aria-live="polite">
              {seats.map((s) => {
                const done = s.intakeCompleted && !s.left;
                return (
                  <li key={s.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <span className="flex min-w-0 items-center gap-2 font-medium text-bridge-ink">
                      {s.left ? (
                        <LogOut className="h-4 w-4 shrink-0 text-bridge-stone rtl:rotate-180" aria-hidden />
                      ) : done ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-bridge-sage" aria-hidden />
                      ) : (
                        <Loader2 className="h-4 w-4 shrink-0 animate-spin text-bridge-stone motion-reduce:animate-none" aria-hidden />
                      )}
                      <bdi className="truncate">{s.displayName}</bdi>
                      {s.id === myId && <span className="shrink-0 font-normal text-bridge-stone">({t.sharedThread.you})</span>}
                    </span>
                    <span className="shrink-0 text-xs">{s.left ? w.left : done ? w.ready : w.chatting}</span>
                  </li>
                );
              })}
              {freeSeats > 0 && (
                <li className="flex items-center gap-2 px-4 py-3 text-bridge-stone">
                  <Circle className="h-4 w-4 shrink-0" strokeDasharray="3 3" aria-hidden />
                  {freeSeats === 1 ? w.freeSeat : w.freeSeats.replace("{n}", String(freeSeats))}
                </li>
              )}
            </ul>
          </div>

          {enough &&
            (canBegin ? (
              <Button type="button" size="lg" variant="brand" className="w-full sm:w-auto" disabled={busy} onClick={() => void begin()}>
                {busy && <Loader2 className="animate-spin" aria-hidden />}
                {t.room.readyForMediation.begin}
              </Button>
            ) : (
              <p className="font-medium text-bridge-ink">{w.hostStarts.replace("{name}", () => hostName ?? "")}</p>
            ))}
          {error && (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-red-800">
              {error}
            </p>
          )}
        </CardContent>
      </Card>

      {freeSeats > 0 && (
        <div className="rounded-xl border border-bridge-mist bg-white p-5 shadow-bridge">
          <p className="mb-4 flex items-center gap-2 font-semibold text-bridge-ink">
            <UserPlus className="h-4 w-4 text-bridge-sage" aria-hidden />
            {t.room.intake.inviteTitle}
          </p>
          <ShareInviteLinks inviteCode={room.inviteCode} />
        </div>
      )}
    </div>
  );
}
