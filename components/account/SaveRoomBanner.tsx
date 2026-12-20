"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, MailPlus, X } from "lucide-react";
import { useBridgeLocale } from "@/components/i18n/BridgeLocaleProvider";
import { roomFetch } from "@/lib/bridge-session";
import { useAccount } from "./useAccount";

/**
 * In a room: offer to save this seat to an email account so it can be
 * opened from any device. If already signed in, saves it automatically.
 */
export function SaveRoomBanner({ roomId, saved }: { roomId: string; saved: boolean }) {
  const { t } = useBridgeLocale();
  const a = t.account;
  const { email } = useAccount();
  const [linkedTo, setLinkedTo] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (!email || saved || linkedTo) return;
    void roomFetch(roomId, `/api/rooms/${encodeURIComponent(roomId)}/link`, { method: "POST" })
      .then((r) => (r.ok ? setLinkedTo(email) : undefined))
      .catch(() => undefined);
  }, [email, saved, linkedTo, roomId]);

  if (linkedTo) {
    return (
      <p className="mx-auto flex max-w-3xl items-center gap-2 px-4 pt-3 text-xs text-bridge-stone sm:px-6" role="status">
        <CheckCircle2 className="h-3.5 w-3.5 text-bridge-sage" aria-hidden />
        {a.roomSaved.replace("{email}", linkedTo)}
      </p>
    );
  }
  if (email !== null || saved || dismissed) return null;

  return (
    <div className="mx-auto max-w-3xl px-4 pt-3 sm:px-6">
      <div className="flex items-center gap-3 rounded-xl border border-bridge-mist bg-white px-4 py-3 text-sm shadow-sm">
        <MailPlus className="h-5 w-5 shrink-0 text-bridge-sage" aria-hidden />
        <p className="min-w-0 flex-1 text-bridge-stone">
          <span className="font-semibold text-bridge-ink">{a.saveRoomTitle}. </span>
          {a.saveRoomBody}
        </p>
        <Link
          href={`/signin?next=${encodeURIComponent(`/room/${roomId}`)}`}
          className="shrink-0 whitespace-nowrap rounded-lg bg-bridge-sage px-3 py-1.5 text-xs font-semibold text-white hover:bg-bridge-sage/90"
        >
          {a.saveRoomButton}
        </Link>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          className="shrink-0 rounded p-1 text-bridge-stone hover:text-bridge-ink"
          aria-label={t.room.toast.dismiss}
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>
    </div>
  );
}
