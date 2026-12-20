import Link from "next/link";
import { cn } from "@/lib/utils";

/** The Bridge logo: an arch over a deck, in a brand-colored tile. */
export function BrandIcon({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-bridge-sage text-white shadow-sm",
        className
      )}
      aria-hidden
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
        <path d="M4 16.5h16" />
        <path d="M6 16.5C7.5 11 9.6 8.5 12 8.5s4.5 2.5 6 8" />
        <path d="M9 16.5v-3.2M15 16.5v-3.2" strokeWidth="1.8" />
      </svg>
    </span>
  );
}

/** Logo + wordmark, linking home. */
export function BrandMark({ className, href = "/" }: { className?: string; href?: string }) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex items-center gap-2.5 rounded-lg text-bridge-ink no-underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-bridge-sage",
        className
      )}
    >
      <BrandIcon />
      <span className="text-lg font-semibold tracking-tight">Bridge</span>
    </Link>
  );
}
