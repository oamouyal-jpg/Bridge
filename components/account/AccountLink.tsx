"use client";

import Link from "next/link";
import { UserRound } from "lucide-react";
import { useBridgeLocale } from "@/components/i18n/BridgeLocaleProvider";
import { useAccount } from "./useAccount";
import { useHasDeviceRooms } from "./useHasRooms";

/** Header link: "Sign in" for visitors, "My rooms" once signed in or once this device has rooms. */
export function AccountLink({ className }: { className?: string }) {
  const { t } = useBridgeLocale();
  const { email } = useAccount();
  const hasRooms = useHasDeviceRooms() || Boolean(email);
  if (email === undefined) return null;
  return (
    <Link
      href={hasRooms ? "/rooms" : "/signin"}
      className={
        className ??
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-sm font-medium text-bridge-ink hover:bg-bridge-sand"
      }
    >
      <UserRound className="h-4 w-4" aria-hidden />
      {hasRooms ? t.account.myRooms : t.account.signIn}
    </Link>
  );
}
