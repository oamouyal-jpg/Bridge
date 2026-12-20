"use client";

import { cn } from "@/lib/utils";

type AmbientBackdropProps = {
  className?: string;
  /** Kept for API compatibility; both settings now draw the same quiet background. */
  emphasis?: "default" | "soft";
};

/**
 * Quiet page background: a plain light canvas with a faint brand tint at the top.
 * (This used to be a stock living-room photo; a calm, solid surface reads as more
 * trustworthy and keeps every panel legible.)
 */
export function AmbientBackdrop({ className }: AmbientBackdropProps) {
  return (
    <div
      className={cn("pointer-events-none fixed inset-0 z-0 bg-bridge-cream", className)}
      aria-hidden
    >
      <div className="absolute inset-x-0 top-0 h-[420px] bg-gradient-to-b from-bridge-honey to-transparent" />
    </div>
  );
}
