"use client";

import { Loader2, LogOut } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useBridgeLocale } from "@/components/i18n/BridgeLocaleProvider";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { roomFetch } from "@/lib/bridge-session";
import type { Room } from "@/lib/types";
import type { Seat } from "./WaitingRoom";

function useRoomAction(roomId: string, onDone: () => Promise<void> | void) {
  const { t } = useBridgeLocale();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run(path: "end" | "leave", body: object) {
    setBusy(true);
    setError(null);
    try {
      const res = await roomFetch(roomId, `/api/rooms/${encodeURIComponent(roomId)}/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error();
      await onDone();
      return true;
    } catch {
      setError(t.panels.error);
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, run };
}

function Failed({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <p role="alert" className="mt-2 text-sm text-red-800">
      {error}
    </p>
  );
}

/** Finishing needs everyone's agreement: ask, answer, or take the question back. */
export function EndRequest({
  room,
  seats,
  myId,
  asking,
  onCloseAsking,
  onChange,
}: {
  room: Room;
  seats: Seat[];
  myId: string;
  /** The person pressed "Finish" and hasn't confirmed yet. */
  asking: boolean;
  onCloseAsking: () => void;
  onChange: () => Promise<void> | void;
}) {
  const { t } = useBridgeLocale();
  const e = t.room.end;
  const { busy, error, run } = useRoomAction(room.id, onChange);
  const req = room.endRequest;
  const name = (id: string) => seats.find((s) => s.id === id)?.displayName ?? "";
  const here = seats.filter((s) => !s.left);
  const alone = here.length <= 1;

  let text: string | undefined;
  let yes: string | undefined;
  let no: string | undefined;
  if (req && !req.declinedBy) {
    const missing = here.filter((s) => !req.agreed.includes(s.id));
    if (!req.agreed.includes(myId)) {
      text = e.asked.replace("{name}", () => name(req.by));
      yes = e.agree;
      no = t.room.sharedSession.endConfirmNo;
    } else if (missing.length) {
      text = e.waiting.replace("{names}", () => missing.map((s) => s.displayName).join(", "));
      no = req.by === myId ? e.takeBack : t.room.sharedSession.endConfirmNo;
    } else {
      // Everyone agreed; the summary is being written (or failed and can be retried).
      text = e.finishing;
      yes = e.agree;
    }
  } else if (asking) {
    text = alone ? e.confirmAlone : e.confirm;
    yes = alone ? e.endNow : e.ask;
    no = t.room.sharedSession.endConfirmNo;
  } else if (req?.declinedBy && req.declinedBy !== myId) {
    text = e.declined.replace("{name}", () => name(req.declinedBy!));
  }
  if (!text) return null;

  return (
    <div
      className="mx-auto w-full max-w-3xl rounded-xl border border-bridge-sage/30 bg-bridge-honey p-4 text-sm shadow-bridge"
      role="status"
      data-testid="end-request"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-bridge-ink">{text}</p>
        <div className="flex shrink-0 flex-wrap gap-2">
          {no && (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={busy}
              onClick={() => (req && !req.declinedBy ? void run("end", { action: "decline" }) : onCloseAsking())}
            >
              {no}
            </Button>
          )}
          {yes && (
            <Button
              type="button"
              size="sm"
              disabled={busy}
              onClick={() => void run("end", { action: "agree" }).then((ok) => ok && onCloseAsking())}
            >
              {busy && <Loader2 className="animate-spin" aria-hidden />}
              {yes}
            </Button>
          )}
        </div>
      </div>
      <Failed error={error} />
    </div>
  );
}

/** Works at once and needs nobody's agreement. */
export function LeaveButton({ roomId, onChange }: { roomId: string; onChange: () => Promise<void> | void }) {
  const { t } = useBridgeLocale();
  const { busy, error, run } = useRoomAction(roomId, onChange);
  return (
    <span>
      <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => void run("leave", {})}>
        <LogOut className="rtl:rotate-180" aria-hidden />
        {t.room.leave.button}
      </Button>
      <Failed error={error} />
    </span>
  );
}

export function LeftScreen({ roomId, onChange }: { roomId: string; onChange: () => Promise<void> | void }) {
  const { t } = useBridgeLocale();
  const { busy, error, run } = useRoomAction(roomId, onChange);
  return (
    <div className="mx-auto max-w-xl px-4 py-12 sm:px-6">
      <Card className="shadow-bridge-lift">
        <CardContent className="space-y-4 p-6 text-sm leading-relaxed text-bridge-stone sm:p-8">
          <h2 className="text-lg font-semibold text-bridge-ink">{t.room.leave.title}</h2>
          <p>{t.room.leave.body}</p>
          <div className="flex flex-wrap gap-2">
            <Button asChild>
              <Link href="/">{t.room.leave.home}</Link>
            </Button>
            <Button type="button" variant="secondary" disabled={busy} onClick={() => void run("leave", { back: true })}>
              {t.room.leave.comeBack}
            </Button>
          </div>
          <Failed error={error} />
        </CardContent>
      </Card>
    </div>
  );
}
