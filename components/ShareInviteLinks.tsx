"use client";

import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { copyToClipboard } from "@/lib/clipboard";
import {
  emailShareUrl,
  facebookShareUrl,
  inviteShareMessage,
  joinRoomUrl,
  whatsAppShareUrl,
} from "@/lib/share-links";
import { Check, Copy, Mail, MessageCircle, Share2 } from "lucide-react";
import { useBridgeLocale } from "@/components/i18n/BridgeLocaleProvider";

type Props = {
  inviteCode: string;
  roomTitle?: string;
  maxParticipants?: number;
  /** Compact = icon row; full = labelled buttons. */
  variant?: "full" | "compact";
};

/**
 * Invite panel: the join link with one obvious "Copy link" action, the short
 * code, and one-tap sharing to WhatsApp / email / Facebook / the OS share sheet.
 */
export function ShareInviteLinks({
  inviteCode,
  roomTitle,
  maxParticipants,
  variant = "full",
}: Props) {
  const { t } = useBridgeLocale();
  const [origin, setOrigin] = useState(
    () => process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ?? ""
  );
  const [copied, setCopied] = useState<"link" | "code" | null>(null);
  const [copyError, setCopyError] = useState(false);
  const [canNativeShare, setCanNativeShare] = useState(false);

  useEffect(() => {
    setOrigin(window.location.origin);
    setCanNativeShare(typeof navigator.share === "function");
  }, []);

  const joinUrl = useMemo(() => (origin ? joinRoomUrl(origin, inviteCode) : ""), [origin, inviteCode]);

  const message = useMemo(
    () => inviteShareMessage({ joinUrl, inviteCode, roomTitle, maxParticipants }),
    [joinUrl, inviteCode, roomTitle, maxParticipants]
  );

  async function copy(text: string, kind: "link" | "code") {
    setCopyError(false);
    if (await copyToClipboard(text)) {
      setCopied(kind);
      window.setTimeout(() => setCopied(null), 2500);
    } else {
      setCopyError(true);
    }
  }

  async function nativeShare() {
    try {
      await navigator.share({ title: "Bridge", text: message, url: joinUrl });
    } catch {
      /* user cancelled */
    }
  }

  if (!joinUrl) return null;

  const compact = variant === "compact";
  const shareBtn = compact ? "h-9 w-9 p-0" : "flex-1 sm:flex-none";

  return (
    <div className="space-y-3">
      <div className="flex items-stretch gap-2">
        <input
          readOnly
          value={joinUrl}
          onFocus={(e) => e.currentTarget.select()}
          aria-label={t.room.intake.linkLabel}
          className="h-10 min-w-0 flex-1 rounded-lg border border-bridge-mist bg-bridge-cream px-3 font-mono text-xs text-bridge-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bridge-sage/25"
          dir="ltr"
        />
        <Button type="button" variant="brand" className="h-10 shrink-0" onClick={() => void copy(joinUrl, "link")}>
          {copied === "link" ? <Check aria-hidden /> : <Copy aria-hidden />}
          <span>{copied === "link" ? t.room.header.copied : t.share.copyLink}</span>
        </Button>
      </div>

      <p className="flex items-center gap-2 text-xs text-bridge-stone">
        {t.room.intake.codeLabel}
        <button
          type="button"
          onClick={() => void copy(inviteCode, "code")}
          className="rounded-md border border-bridge-mist bg-white px-2 py-0.5 font-mono text-sm font-semibold tracking-wider text-bridge-ink hover:bg-bridge-sand/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-bridge-sage"
          aria-label={`${t.room.header.copyAriaPrefix} ${inviteCode}`}
          title={t.room.header.copyTitle}
          dir="ltr"
        >
          {inviteCode}
        </button>
        {copied === "code" && <span className="text-bridge-sage">{t.room.header.copied}</span>}
      </p>

      <p className="text-xs leading-relaxed text-bridge-stone">{t.account.codeForThem}</p>

      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" size={compact ? "icon" : "sm"} className={shareBtn} asChild>
          <a href={whatsAppShareUrl(message)} target="_blank" rel="noopener noreferrer" aria-label={t.share.whatsapp}>
            <MessageCircle aria-hidden />
            {!compact && <span>{t.share.whatsapp}</span>}
          </a>
        </Button>
        <Button variant="secondary" size={compact ? "icon" : "sm"} className={shareBtn} asChild>
          <a href={emailShareUrl("Bridge", `${message}\n\n`)} aria-label={t.share.email}>
            <Mail aria-hidden />
            {!compact && <span>{t.share.email}</span>}
          </a>
        </Button>
        <Button variant="secondary" size={compact ? "icon" : "sm"} className={shareBtn} asChild>
          <a href={facebookShareUrl(joinUrl)} target="_blank" rel="noopener noreferrer" aria-label={t.share.facebook}>
            <span className="text-sm font-bold leading-none" aria-hidden>
              f
            </span>
            {!compact && <span>{t.share.facebook}</span>}
          </a>
        </Button>
        {canNativeShare && (
          <Button
            type="button"
            variant="secondary"
            size={compact ? "icon" : "sm"}
            className={shareBtn}
            onClick={() => void nativeShare()}
            aria-label={t.share.shareNative}
          >
            <Share2 aria-hidden />
            {!compact && <span>{t.share.shareNative}</span>}
          </Button>
        )}
      </div>

      {copyError && (
        <p className="text-xs text-red-700" role="alert">
          {t.room.header.copyBlocked}
        </p>
      )}
    </div>
  );
}
