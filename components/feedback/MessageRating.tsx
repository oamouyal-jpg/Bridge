"use client";

import { useState } from "react";
import { ThumbsDown, ThumbsUp } from "lucide-react";
import { useBridgeLocale } from "@/components/i18n/BridgeLocaleProvider";
import { roomFetch } from "@/lib/bridge-session";
import type { MessageRating as Rating } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Private helpful / missed verdict on a rewritten message someone sent you. */
export function MessageRating({
  roomId,
  participantId,
  messageId,
  initial,
}: {
  roomId: string;
  participantId: string;
  messageId: string;
  initial?: Rating;
}) {
  const { t } = useBridgeLocale();
  const [rating, setRating] = useState<Rating | undefined>(initial);
  const [justRated, setJustRated] = useState(false);

  async function rate(next: Rating) {
    if (next === rating) return;
    const prev = rating;
    setRating(next);
    setJustRated(true);
    try {
      const res = await roomFetch(roomId, `/api/rooms/${encodeURIComponent(roomId)}/feedback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ participantId, type: "message_rating", messageId, rating: next }),
      });
      if (!res.ok) throw new Error();
    } catch {
      setRating(prev);
      setJustRated(false);
    }
  }

  const btn = (value: Rating, Icon: typeof ThumbsUp, label: string) => (
    <button
      type="button"
      onClick={() => void rate(value)}
      aria-pressed={rating === value}
      aria-label={label}
      title={label}
      className={cn(
        "inline-flex h-7 w-7 items-center justify-center rounded-full text-bridge-stone transition-colors hover:bg-bridge-honey hover:text-bridge-sage",
        rating === value && (value === "helpful" ? "bg-bridge-honey text-bridge-sage" : "bg-amber-50 text-amber-700")
      )}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden />
    </button>
  );

  return (
    <span className="inline-flex items-center gap-0.5" role="group" aria-label={t.feedback.rateQuestion} title={t.feedback.privateNote}>
      {btn("helpful", ThumbsUp, t.feedback.helpful)}
      {btn("missed", ThumbsDown, t.feedback.missed)}
      {justRated && <span className="ms-1 text-[11px] text-bridge-stone" role="status">{t.feedback.rateThanks}</span>}
    </span>
  );
}
