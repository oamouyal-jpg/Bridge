"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BellOff, Loader2 } from "lucide-react";
import { AppTopBar } from "@/components/AppTopBar";
import { useBridgeLocale } from "@/components/i18n/BridgeLocaleProvider";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { WarmPageFrame } from "@/components/WarmPageFrame";

/** Opened from "Turn off email reminders" in an email. Needs a press, so link scanners can't trigger it. */
export default function RemindersOffPage() {
  const { t } = useBridgeLocale();
  const r = t.reminders;
  const [token, setToken] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "done" | "failed">("idle");

  useEffect(() => {
    setToken(new URLSearchParams(window.location.search).get("token") ?? "");
  }, []);

  async function turnOff() {
    setState("busy");
    const res = await fetch("/api/reminders/off", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    }).catch(() => undefined);
    setState(res?.ok ? "done" : "failed");
  }

  return (
    <WarmPageFrame>
      <AppTopBar />
      <main className="px-4 py-10 sm:py-16">
        <div className="mx-auto max-w-md">
          <Card className="shadow-bridge-lift">
            <CardContent className="space-y-4 p-6 sm:p-8">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-bridge-honey text-bridge-sage">
                <BellOff className="h-5 w-5" aria-hidden />
              </span>
              <h1 className="text-2xl font-semibold tracking-tight text-bridge-ink">{r.offTitle}</h1>
              {state === "done" ? (
                <p className="text-sm text-bridge-ink" role="status">{r.offDone}</p>
              ) : state === "failed" ? (
                <p className="text-sm text-red-800" role="alert">{r.offFailed}</p>
              ) : (
                <>
                  <p className="text-sm leading-relaxed text-bridge-stone">{r.offBody}</p>
                  <Button type="button" className="w-full" disabled={!token || state === "busy"} onClick={() => void turnOff()}>
                    {state === "busy" && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
                    {r.offButton}
                  </Button>
                </>
              )}
              <Link href="/rooms" className="block text-sm font-medium text-bridge-sage underline">
                {t.account.myRooms}
              </Link>
            </CardContent>
          </Card>
        </div>
      </main>
    </WarmPageFrame>
  );
}
