import { NextResponse } from "next/server";
import { createLoginToken, normalizeEmail } from "@/lib/accounts";
import { isEmailConfigured, sendEmail, simpleEmailHtml } from "@/lib/email";
import { getMessages, isRtlLocale } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/i18n/server-locale";

/**
 * Email a one-time sign-in link. Always answers the same way whether or not
 * the address has an account, so it can't be used to discover who uses Bridge.
 */

const WINDOW_MS = 15 * 60_000;
const hits = new Map<string, number[]>();
function limited(key: string, max: number): boolean {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(key, recent);
  return recent.length > max;
}

function safeNext(raw: unknown): string | undefined {
  // Only same-site paths, never "//host" or absolute URLs.
  return typeof raw === "string" && /^\/(?!\/)[\w\-/?=&%.]*$/.test(raw) ? raw : undefined;
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { email?: unknown; next?: unknown };
  const email = normalizeEmail(body.email);
  if (!email) return NextResponse.json({ error: "invalid_email" }, { status: 400 });

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (limited(`e:${email}`, 5) || limited(`ip:${ip}`, 20)) {
    return NextResponse.json({ error: "Too many sign-in requests. Try again in a few minutes." }, { status: 429 });
  }

  const token = createLoginToken(email);
  const origin = process.env.BRIDGE_PUBLIC_URL?.trim().replace(/\/$/, "") || new URL(request.url).origin;
  const next = safeNext(body.next);
  const link = `${origin}/auth/verify?token=${encodeURIComponent(token)}${next ? `&next=${encodeURIComponent(next)}` : ""}`;

  const locale = await getRequestLocale();
  const a = getMessages(locale).account;
  try {
    await sendEmail({
      to: email,
      subject: a.emailSubject,
      text: `${a.emailHeading}\n\n${a.emailBody}\n\n${link}\n\n${a.emailFooter}`,
      html: simpleEmailHtml({
        heading: a.emailHeading,
        body: a.emailBody,
        button: a.emailButton,
        url: link,
        footer: a.emailFooter,
        dir: isRtlLocale(locale) ? "rtl" : "ltr",
      }),
    });
  } catch (err) {
    console.error("[bridge] sign-in email failed", err);
    return NextResponse.json({ error: "Could not send the email. Please try again." }, { status: 502 });
  }

  // Local testing without an email provider: hand the link straight back.
  const devLink = !isEmailConfigured() && process.env.NODE_ENV !== "production" ? link : undefined;
  return NextResponse.json({ ok: true, devLink });
}
