"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { AppTopBar } from "@/components/AppTopBar";
import { useBridgeLocale } from "@/components/i18n/BridgeLocaleProvider";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { WarmPageFrame } from "@/components/WarmPageFrame";
import { loadMyRooms } from "@/components/account/MyRooms";

/**
 * The page a sign-in link opens. Signing in needs a button press (a POST),
 * because email security scanners open links automatically and would
 * otherwise use up the one-time token before the person clicks it.
 */
export default function VerifyPage() {
  const { t } = useBridgeLocale();
  const a = t.account;
  const router = useRouter();
  const [token, setToken] = useState("");
  const [next, setNext] = useState("/rooms");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    setToken(p.get("token") ?? "");
    const n = p.get("next");
    if (n && /^\/(?!\/)/.test(n)) setNext(n);
  }, []);

  async function confirm() {
    setBusy(true);
    try {
      const res = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      if (!res.ok) throw new Error();
      // Only one conversation: go straight in instead of showing a list of one.
      const list = next === "/rooms" ? await loadMyRooms().catch(() => null) : null;
      router.replace(list?.rooms.length === 1 ? `/room/${list.rooms[0].roomId}` : next);
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  return (
    <WarmPageFrame>
      <AppTopBar />
      <main className="px-4 py-10 sm:py-16">
        <div className="mx-auto max-w-md">
          <Card className="shadow-bridge-lift">
            <CardContent className="space-y-4 p-6 sm:p-8">
              <h1 className="text-2xl font-semibold tracking-tight text-bridge-ink">{a.verifyTitle}</h1>
              {failed ? (
                <>
                  <p role="alert" className="text-sm leading-relaxed text-red-800">{a.verifyFailed}</p>
                  <Button asChild variant="secondary">
                    <Link href={`/signin?next=${encodeURIComponent(next)}`}>{a.sendLink}</Link>
                  </Button>
                </>
              ) : (
                <>
                  <p className="text-sm leading-relaxed text-bridge-stone">{a.verifyBody}</p>
                  <Button type="button" size="lg" className="w-full" disabled={!token || busy} onClick={() => void confirm()}>
                    {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
                    {busy ? a.verifying : a.verifyButton}
                  </Button>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      </main>
    </WarmPageFrame>
  );
}
