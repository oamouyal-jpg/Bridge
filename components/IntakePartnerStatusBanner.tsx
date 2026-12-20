"use client";

import { Bell } from "lucide-react";
import type { Participant, RoomStatus } from "@/lib/types";
import { useBridgeLocale } from "@/components/i18n/BridgeLocaleProvider";

type OtherLite = { displayName: string; intakeCompleted: boolean };

/**
 * Lets each person see when others are still in private background intake — no content leaked.
 */
export function IntakePartnerStatusBanner({
  roomStatus,
  me,
  others,
}: {
  roomStatus: RoomStatus;
  me?: Participant;
  others?: OtherLite[];
}) {
  const { t } = useBridgeLocale();
  const p = t.panels;
  if (roomStatus !== "intake_in_progress") return null;
  if (!others?.length) return null;

  const meDone = Boolean(me?.intakeCompleted);
  const incomplete = others.filter((o) => !o.intakeCompleted);
  const allOthersDone = incomplete.length === 0;

  if (meDone && allOthersDone) return null;

  const listNames = (arr: OtherLite[], max = 4) => {
    const labels = arr.slice(0, max).map((o) => o.displayName);
    const extra = arr.length > max ? ` ${p.moreNames.replace("{n}", String(arr.length - max))}` : "";
    return labels.join(", ") + extra;
  };

  const many = incomplete.length > 1;
  const names = listNames(incomplete);
  const body = !meDone && allOthersDone
    ? p.partnerOthersDone
    : !meDone
      ? (many ? p.partnerStillInMany : p.partnerStillInOne).replace("{names}", names)
      : (many ? p.partnerMeDoneMany : p.partnerMeDoneOne).replace("{names}", names);

  return (
    <div
      className="flex gap-3 rounded-xl border border-bridge-sage/25 bg-bridge-honey p-4 text-sm text-bridge-ink"
      role="status"
      aria-live="polite"
    >
      <Bell className="mt-0.5 h-5 w-5 shrink-0 text-bridge-sage" aria-hidden />
      <div>
        <p className="font-semibold">{p.partnerUpdate}</p>
        <p className="mt-1 leading-relaxed text-bridge-stone">{body}</p>
      </div>
    </div>
  );
}
