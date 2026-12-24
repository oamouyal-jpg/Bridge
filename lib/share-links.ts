/** URL builders for sharing — works with WhatsApp, Facebook, email, and copy-to-clipboard flows. */

import type { BridgeMessages } from "./i18n/schema";

export function whatsAppShareUrl(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

export function facebookShareUrl(pageUrl: string): string {
  return `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(pageUrl)}`;
}

export function emailShareUrl(subject: string, body: string): string {
  return `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function joinRoomUrl(origin: string, inviteCode: string): string {
  const base = origin.replace(/\/$/, "");
  return `${base}/join?code=${encodeURIComponent(inviteCode)}`;
}

/** The invitation itself, in the sender's language. */
export function inviteShareMessage(opts: {
  origin: string;
  joinUrl: string;
  inviteCode: string;
  text: BridgeMessages["share"]["invite"];
}): string {
  const { origin, joinUrl, inviteCode, text } = opts;
  const code = text.code
    .replace("{url}", () => `${origin.replace(/\/$/, "")}/join`)
    .replace("{code}", () => inviteCode);
  return [text.hello, `${text.open}\n${joinUrl}`, text.flow, code].join("\n\n");
}
