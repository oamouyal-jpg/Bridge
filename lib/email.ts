/**
 * Outgoing email. Uses Resend's HTTP API when RESEND_API_KEY is set (no SDK
 * needed). Without it, in development the message is printed to the server
 * log instead, so sign-in can be tested locally; in production sending fails
 * loudly rather than pretending to work.
 */

export type Email = { to: string; subject: string; text: string; html: string; headers?: Record<string, string> };

export function isEmailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

export async function sendEmail(msg: Email): Promise<void> {
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("Email is not configured (set RESEND_API_KEY and BRIDGE_EMAIL_FROM).");
    }
    console.log(`\n[bridge] (dev) email to ${msg.to}: ${msg.subject}\n${msg.text}\n`);
    return;
  }
  const from = process.env.BRIDGE_EMAIL_FROM?.trim() || "Bridge <onboarding@resend.dev>";
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [msg.to], subject: msg.subject, text: msg.text, html: msg.html, headers: msg.headers }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Email provider error ${res.status}: ${body.slice(0, 200)}`);
  }
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** A plain, accessible one-button email. */
export function simpleEmailHtml(opts: {
  heading: string;
  body: string;
  button: string;
  url: string;
  footer: string;
  footerLink?: { label: string; url: string };
  dir?: "ltr" | "rtl";
}) {
  const url = escapeHtml(opts.url);
  return `<!doctype html><html dir="${opts.dir ?? "ltr"}"><body style="margin:0;background:#f7f8fa;font-family:Inter,Segoe UI,Arial,sans-serif;color:#111827">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" style="max-width:480px;background:#ffffff;border:1px solid #e2e6eb;border-radius:12px" cellpadding="0" cellspacing="0"><tr><td style="padding:28px">
<p style="margin:0 0 16px;font-weight:600;color:#0f766e">Bridge</p>
<h1 style="margin:0 0 12px;font-size:20px">${escapeHtml(opts.heading)}</h1>
<p style="margin:0 0 24px;line-height:1.6;color:#5b6573">${escapeHtml(opts.body)}</p>
<a href="${url}" style="display:inline-block;background:#0f766e;color:#ffffff;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:8px">${escapeHtml(opts.button)}</a>
<p style="margin:24px 0 0;font-size:12px;line-height:1.6;color:#5b6573">${escapeHtml(opts.footer)}${
    opts.footerLink
      ? ` <a href="${escapeHtml(opts.footerLink.url)}" style="color:#5b6573">${escapeHtml(opts.footerLink.label)}</a>`
      : ""
  }</p>
</td></tr></table></td></tr></table></body></html>`;
}
