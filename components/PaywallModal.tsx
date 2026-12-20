"use client";

import { roomFetch } from "@/lib/bridge-session";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PRICING_USD } from "@/lib/pricing";
import type { PaymentProductType } from "@/lib/types";
import { useBridgeLocale } from "@/components/i18n/BridgeLocaleProvider";

const PRICES: Record<PaymentProductType, number> = {
  resolution: PRICING_USD.resolution,
  insight: PRICING_USD.insight,
  extend_session: PRICING_USD.extendSession,
  subscription: PRICING_USD.unlimitedMonthly,
  business: PRICING_USD.businessRoom,
  prepare: PRICING_USD.prepareConversation,
};

export function PaywallModal({
  open,
  product,
  roomId,
  participantId,
  onClose,
}: {
  open: boolean;
  product: PaymentProductType | null;
  roomId: string;
  participantId: string;
  onClose: () => void;
}) {
  const { t } = useBridgeLocale();
  const pw = t.paywall;
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function startCheckout() {
    if (!product) return;
    setBusy(true);
    setErr(null);
    try {
      const res = await roomFetch(roomId, "/api/payments/create-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: product, roomId, participantId }),
      });
      const data = (await res.json()) as { checkoutUrl?: string; error?: string };
      if (!res.ok) throw new Error(data.error ?? t.panels.error);
      if (data.checkoutUrl) {
        window.location.href = data.checkoutUrl;
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : t.panels.error);
    } finally {
      setBusy(false);
    }
  }

  if (!open || !product) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-bridge-ink/40 p-4 backdrop-blur-sm max-md:bg-bridge-ink/55 max-md:backdrop-blur-none">
      <Card className="relative max-w-md border-bridge-mist shadow-xl">
        <CardHeader>
          <CardTitle className="font-display text-xl">{pw.titles[product]}</CardTitle>
          <p className="text-sm leading-relaxed text-bridge-stone">{pw.blurbs[product]}</p>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-lg font-medium text-bridge-ink">
            {pw.unlockFor.replace("{price}", `$${PRICES[product]}`)}
            {product === "subscription" ? pw.perMonth : ""}
          </p>
          {err && <p className="text-sm text-red-700">{err}</p>}
          <div className="flex flex-wrap gap-2">
            <Button disabled={busy} onClick={() => void startCheckout()}>
              {busy ? pw.redirecting : pw.checkout}
            </Button>
            <Button variant="secondary" type="button" onClick={onClose}>
              {pw.notNow}
            </Button>
          </div>
          <p className="text-xs text-bridge-stone">
            {pw.footnote}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
