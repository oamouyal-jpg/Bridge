"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { MailCheck } from "lucide-react";
import { useAccount } from "@/components/account/useAccount";
import { ConsentLine } from "@/components/legal/LegalLinks";
import { AppTopBar } from "@/components/AppTopBar";
import { useBridgeLocale } from "@/components/i18n/BridgeLocaleProvider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { WarmPageFrame } from "@/components/WarmPageFrame";

export default function SignInPage() {
  const { t } = useBridgeLocale();
  const a = t.account;
  const [email, setEmail] = useState("");
  const [next, setNext] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [devLink, setDevLink] = useState<string | undefined>();

  const router = useRouter();
  const { email: signedInAs } = useAccount();
  useEffect(() => {
    const n = new URLSearchParams(window.location.search).get("next") ?? undefined;
    setNext(n);
    if (signedInAs) router.replace(n && /^\/(?!\/)/.test(n) ? n : "/rooms");
  }, [signedInAs, router]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, next }),
      });
      const data = (await res.json()) as { error?: string; devLink?: string };
      if (!res.ok) throw new Error(data.error === "invalid_email" ? a.invalidEmail : (data.error ?? t.panels.error));
      setSentTo(email.trim());
      setDevLink(data.devLink);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.panels.error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <WarmPageFrame>
      <AppTopBar />
      <main className="px-4 py-10 sm:py-16">
        <div className="mx-auto max-w-md">
          <Card className="shadow-bridge-lift">
            {sentTo ? (
              <CardContent className="space-y-4 p-6 sm:p-8">
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-bridge-honey text-bridge-sage">
                  <MailCheck className="h-5 w-5" aria-hidden />
                </span>
                <h1 className="text-2xl font-semibold tracking-tight text-bridge-ink">{a.checkEmailTitle}</h1>
                <p className="text-sm leading-relaxed text-bridge-stone" role="status">
                  {a.checkEmailBody.replace("{email}", sentTo)}
                </p>
                {devLink && (
                  <div className="rounded-lg border border-dashed border-bridge-mist bg-bridge-cream p-3 text-sm">
                    <p className="text-bridge-stone">{a.devLinkNote}</p>
                    <a href={devLink} className="mt-1 block break-all font-medium text-bridge-sage underline">
                      {devLink}
                    </a>
                  </div>
                )}
                <Button type="button" variant="ghost" onClick={() => { setSentTo(null); setDevLink(undefined); }}>
                  {a.useDifferentEmail}
                </Button>
              </CardContent>
            ) : (
              <>
                <CardHeader className="space-y-2 p-6 sm:p-8 sm:pb-6">
                  <CardTitle className="text-2xl">{a.signInTitle}</CardTitle>
                  <CardDescription>{a.signInBody}</CardDescription>
                </CardHeader>
                <CardContent className="p-6 pt-0 sm:p-8 sm:pt-0">
                  <form onSubmit={onSubmit} className="space-y-5">
                    <label className="block text-sm font-medium text-bridge-ink">
                      {a.emailLabel}
                      <Input
                        type="email"
                        required
                        autoFocus
                        autoComplete="email"
                        inputMode="email"
                        dir="ltr"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder={a.emailPlaceholder}
                        className="mt-2"
                        disabled={busy}
                      />
                    </label>
                    {error && (
                      <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
                        {error}
                      </p>
                    )}
                    <Button type="submit" size="lg" disabled={busy} className="w-full">
                      {busy ? a.sending : a.sendLink}
                    </Button>
                    <ConsentLine />
              </form>
                </CardContent>
              </>
            )}
          </Card>
        </div>
      </main>
    </WarmPageFrame>
  );
}
