"use client";

import { roomFetch } from "@/lib/bridge-session";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useBridgeLocale } from "@/components/i18n/BridgeLocaleProvider";
import type {
  AdvancedInsightReport,
  PaymentProductType,
  PrepareConversationKind,
  ResolutionGeneration,
  ResolutionGenerationType,
  RoomCredits,
  RoomEntitlements,
} from "@/lib/types";

export function MonetizationPanel({
  roomId,
  participantId,
  sharedCount,
  writerCount,
  riskLevel,
  credits,
  entitlements,
  isBusiness,
  messagesRemaining,
  resolutionOutputs,
  latestInsightReport,
  freeMode = false,
  onPaywall,
  onRefresh,
}: {
  roomId: string;
  participantId: string;
  sharedCount: number;
  /** How many people have written; the report about both sides needs two. */
  writerCount: number;
  riskLevel?: "low" | "medium" | "high";
  credits: RoomCredits;
  entitlements: RoomEntitlements;
  isBusiness: boolean;
  messagesRemaining: number | null;
  resolutionOutputs: ResolutionGeneration[];
  latestInsightReport?: AdvancedInsightReport;
  /**
   * When true the server has BRIDGE_FREE_MODE on, so every feature succeeds
   * without a purchase. Hide credit counters, the +30 / unlimited / business
   * upsells, and the "free messages left" warning so the UI matches reality.
   */
  freeMode?: boolean;
  onPaywall: (p: PaymentProductType) => void;
  onRefresh: () => Promise<void>;
}) {
  const { t } = useBridgeLocale();
  const p = t.panels;
  const resolutionLabel: Record<ResolutionGenerationType, string> = {
    repair: p.repair,
    boundary: p.boundary,
    closure: p.closure,
    prepare_meeting: p.prepareMeeting,
  };
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function postJson<T>(url: string, body: object): Promise<{ res: Response; data: T }> {
    const res = await roomFetch(roomId, url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ participantId, ...body }),
    });
    const data = (await res.json()) as T;
    return { res, data };
  }

  async function resolution(type: ResolutionGenerationType) {
    setBusy(`resolution-${type}`);
    setErr(null);
    try {
      const { res, data } = await postJson<{ error?: string; code?: string; resolution?: ResolutionGeneration }>(
        `/api/rooms/${encodeURIComponent(roomId)}/generate-resolution`,
        { type }
      );
      if (res.status === 402) {
        onPaywall("resolution");
        return;
      }
      if (!res.ok) throw new Error((data as { error?: string }).error ?? p.error);
      await onRefresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : p.error);
    } finally {
      setBusy(null);
    }
  }

  async function insightReport() {
    setBusy("insight");
    setErr(null);
    try {
      const { res, data } = await postJson<{ error?: string }>(
        `/api/rooms/${encodeURIComponent(roomId)}/insight-report`,
        {}
      );
      if (res.status === 402) {
        onPaywall("insight");
        return;
      }
      if (!res.ok) throw new Error(data.error ?? p.error);
      await onRefresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : p.error);
    } finally {
      setBusy(null);
    }
  }

  async function prepare(kind: PrepareConversationKind) {
    setBusy(`prepare-${kind}`);
    setErr(null);
    try {
      const { res, data } = await postJson<{ error?: string }>(
        `/api/rooms/${encodeURIComponent(roomId)}/prepare-conversation`,
        { kind }
      );
      if (res.status === 402) {
        onPaywall("prepare");
        return;
      }
      if (!res.ok) throw new Error(data.error ?? p.error);
      await onRefresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : p.error);
    } finally {
      setBusy(null);
    }
  }

  const showResolutionPrompt =
    sharedCount >= 5 && sharedCount <= 12 && credits.resolution === 0;
  const showEscalationPrompt = riskLevel === "high" || riskLevel === "medium";
  const showStallPrompt = sharedCount >= 14 && sharedCount <= 20;

  return (
    <div className="space-y-4">
      {(showResolutionPrompt || showEscalationPrompt || showStallPrompt) && (
        <Card className="border-bridge-mist bg-white">
          <CardContent className="space-y-2 p-4 text-sm text-bridge-stone">
            {showResolutionPrompt && (
              <p>
                <span className="font-medium text-bridge-ink">{p.promptResolveTitle}</span>{" "}
                {p.promptResolveBody}
              </p>
            )}
            {showEscalationPrompt && (
              <p>
                <span className="font-medium text-bridge-ink">{p.promptDeescalateTitle}</span>{" "}
                {p.promptDeescalateBody}
              </p>
            )}
            {showStallPrompt && (
              <p>
                <span className="font-medium text-bridge-ink">{p.promptStructuredTitle}</span>{" "}
                {p.promptStructuredBody}
              </p>
            )}
          </CardContent>
        </Card>
      )}

      <Card className="border-bridge-mist bg-white">
        <CardHeader>
          <CardTitle className="font-display text-lg">{p.outcomesTitle}</CardTitle>
          <p className="text-sm text-bridge-stone">
            {freeMode ? p.outcomesFreeBlurb : p.outcomesPaidBlurb}
          </p>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          {!freeMode &&
            messagesRemaining !== null &&
            messagesRemaining <= 5 &&
            messagesRemaining > 0 && (
              <p className="rounded-xl bg-amber-50 px-3 py-2 text-amber-950">
                {p.messagesLeft.replace("{n}", String(messagesRemaining))}
              </p>
            )}
          {err && <p className="text-red-700">{err}</p>}

          <div>
            <p className="font-medium text-bridge-ink">{p.resolutionHeading}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="secondary"
                disabled={!!busy}
                onClick={() => void resolution("repair")}
              >
                {busy === "resolution-repair" ? "…" : p.repair}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={!!busy}
                onClick={() => void resolution("boundary")}
              >
                {busy === "resolution-boundary" ? "…" : p.boundary}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={!!busy}
                onClick={() => void resolution("closure")}
              >
                {busy === "resolution-closure" ? "…" : p.closure}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={!!busy}
                onClick={() => void resolution("prepare_meeting")}
              >
                {busy === "resolution-prepare_meeting" ? "…" : p.prepareMeeting}
              </Button>
            </div>
            {!freeMode && (
              <p className="mt-1 text-xs text-bridge-stone">{p.credits.replace("{n}", String(credits.resolution))}</p>
            )}
          </div>

          <div className="border-t border-bridge-mist pt-3">
            <p className="font-medium text-bridge-ink">{p.insightHeading}</p>
            <Button
              size="sm"
              className="mt-2"
              disabled={!!busy || writerCount < 2}
              onClick={() => void insightReport()}
            >
              {busy === "insight" ? "…" : p.insightButton}
            </Button>
            {writerCount < 2 && <p className="mt-1 text-xs text-bridge-stone">{p.insightNeedsTwo}</p>}
            {!freeMode && (
              <p className="mt-1 text-xs text-bridge-stone">{p.credits.replace("{n}", String(credits.insightReport))}</p>
            )}
          </div>

          <div className="border-t border-bridge-mist pt-3">
            <p className="font-medium text-bridge-ink">{p.prepareHeading}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={!!busy}
                onClick={() => void prepare("in_person")}
              >
                {p.inPerson}
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={!!busy}
                onClick={() => void prepare("phone")}
              >
                {p.phone}
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={!!busy}
                onClick={() => void prepare("final_message")}
              >
                {p.finalMessage}
              </Button>
            </div>
            {!freeMode && (
              <p className="mt-1 text-xs text-bridge-stone">
                {p.credits.replace("{n}", String(credits.prepareConversation))}
              </p>
            )}
          </div>

          {!freeMode && (
            <div className="flex flex-wrap gap-2 border-t border-bridge-mist pt-3">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => onPaywall("extend_session")}
              >
                {p.plus30}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => onPaywall("subscription")}
              >
                {p.unlimited}
              </Button>
              {(isBusiness || entitlements.businessMode) && (
                <p className="w-full text-xs text-bridge-sage">
                  {entitlements.businessMode ? p.businessActive : p.businessAvailable}
                </p>
              )}
              {isBusiness && !entitlements.businessMode && (
                <Button size="sm" onClick={() => onPaywall("business")}>
                  {p.unlockTeam}
                </Button>
              )}
            </div>
          )}

          {resolutionOutputs.length > 0 && (
            <div className="rounded-xl border border-bridge-mist bg-bridge-cream/40 p-3 text-xs">
              <p className="font-medium text-bridge-ink">{p.recentOutputs}</p>
              <ul className="mt-2 list-disc space-y-1 ps-4 text-bridge-stone">
                {resolutionOutputs.slice(-3).map((r) => (
                  <li key={r.createdAt + r.type}>
                    <span className="font-medium">{resolutionLabel[r.type] ?? r.type}</span>: {r.title}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {latestInsightReport && (
            <div className="rounded-xl border border-bridge-mist bg-bridge-cream/40 p-3 text-xs text-bridge-stone">
              <p className="font-medium text-bridge-ink">{p.latestInsight}</p>
              <p className="mt-2">{latestInsightReport.summary}</p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
