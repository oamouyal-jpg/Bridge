"use client";

import Link from "next/link";
import { Check, LogOut, Users } from "lucide-react";
import { BrandIcon } from "@/components/BrandMark";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { useBridgeLocale } from "@/components/i18n/BridgeLocaleProvider";
import type { Room, RoomStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

function stepIndex(status: RoomStatus): number {
  if (status === "completed") return 2;
  if (status === "ready_for_mediation" || status === "active" || status === "paused") return 1;
  return 0;
}

/** Where this room is: private chat → shared conversation → summary. */
function RoomProgress({ status }: { status: RoomStatus }) {
  const { t } = useBridgeLocale();
  const current = stepIndex(status);
  const steps = [t.room.steps.private, t.room.steps.shared, t.room.steps.summary];

  return (
    <ol className="mx-auto flex max-w-6xl items-center gap-2 overflow-x-auto px-4 pb-3 text-xs sm:gap-3 sm:px-6 sm:text-sm">
      {steps.map((label, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <li key={label} className="flex shrink-0 items-center gap-2 sm:gap-3">
            {i > 0 && (
              <span
                className={cn("h-px w-5 sm:w-10", done || active ? "bg-bridge-sage" : "bg-bridge-mist")}
                aria-hidden
              />
            )}
            <span
              className={cn(
                "flex items-center gap-2",
                active ? "font-semibold text-bridge-ink" : done ? "text-bridge-sage" : "text-bridge-stone"
              )}
              aria-current={active ? "step" : undefined}
            >
              <span
                className={cn(
                  "flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-semibold",
                  done && "bg-bridge-sage text-white",
                  active && "bg-bridge-ink text-white",
                  !done && !active && "border border-bridge-mist bg-white text-bridge-stone"
                )}
              >
                {done ? <Check className="h-3 w-3" aria-hidden /> : i + 1}
              </span>
              {/* On phones only the current step is named, so the bar fits. */}
              <span className={active ? undefined : "max-sm:sr-only"}>{label}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export function RoomHeader({
  room,
  participantCount,
  onExitHref = "/",
}: {
  room: Room;
  participantCount: number;
  onExitHref?: string;
}) {
  const { t } = useBridgeLocale();

  return (
    <header className="bridge-sticky-header">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href="/"
            className="shrink-0 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bridge-sage"
            aria-label="Bridge"
          >
            <BrandIcon />
          </Link>
          <span className="h-6 w-px shrink-0 bg-bridge-mist" aria-hidden />
          <div className="min-w-0">
            <h1 className="truncate text-base font-semibold leading-tight text-bridge-ink">{room.title}</h1>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-bridge-stone">
              <Users className="h-3.5 w-3.5" aria-hidden />
              <span className="tabular-nums">
                {participantCount} / {room.maxParticipants ?? 2}
              </span>
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <LanguageSwitcher className="max-sm:hidden" />
          <Link
            href={onExitHref}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-bridge-stone transition-colors hover:bg-bridge-sand hover:text-bridge-ink"
          >
            <LogOut className="h-4 w-4 rtl:rotate-180" aria-hidden />
            <span className="max-sm:sr-only">{t.room.header.exit}</span>
          </Link>
        </div>
      </div>
      <RoomProgress status={room.status} />
    </header>
  );
}
