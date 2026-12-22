"use client";

import Link from "next/link";
import { useBridgeLocale } from "@/components/i18n/BridgeLocaleProvider";

const cls = "underline hover:text-bridge-ink";

export function LegalLinks() {
  const { t } = useBridgeLocale();
  return (
    <>
      <Link href="/privacy" className={cls}>{t.legal.privacy}</Link>
      <Link href="/terms" className={cls}>{t.legal.terms}</Link>
    </>
  );
}

/** "By continuing you agree to the Terms and Privacy", with the links in place. */
export function ConsentLine() {
  const { t } = useBridgeLocale();
  return (
    <p className="text-center text-xs leading-relaxed text-bridge-stone">
      {t.legal.agree.split(/(\{terms\}|\{privacy\})/).map((part, i) =>
        part === "{terms}" ? (
          <Link key={i} href="/terms" target="_blank" className={cls}>{t.legal.terms}</Link>
        ) : part === "{privacy}" ? (
          <Link key={i} href="/privacy" target="_blank" className={cls}>{t.legal.privacy}</Link>
        ) : (
          part
        )
      )}
    </p>
  );
}
