"use client";

import type { ReactNode } from "react";
import { BrandMark } from "@/components/BrandMark";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { AccountLink } from "@/components/account/AccountLink";

/** Slim top bar for app pages (create, join, download): logo home + language. */
export function AppTopBar({ children }: { children?: ReactNode }) {
  return (
    <header className="border-b border-bridge-mist bg-white">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <BrandMark />
        <div className="flex items-center gap-2">
          {children}
          <AccountLink />
          <LanguageSwitcher />
        </div>
      </div>
    </header>
  );
}
