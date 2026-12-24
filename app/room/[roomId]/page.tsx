"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { IntakeChat } from "@/components/IntakeChat";
import { InsightPanel } from "@/components/InsightPanel";
import { PrivateComposer } from "@/components/PrivateComposer";
import { RoomHeader } from "@/components/RoomHeader";
import { RoomJoinToasts, type RoomJoinToast } from "@/components/RoomJoinToasts";
import { isStatement, SharedThread } from "@/components/SharedThread";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { adoptSeat, clearSession, fetchSeat, loadSession, roomFetch, type BridgeSession } from "@/lib/bridge-session";
import { MonetizationPanel } from "@/components/MonetizationPanel";
import { PaywallModal } from "@/components/PaywallModal";
import { SafetySignalsBanner } from "@/components/SafetySignalsBanner";
import { PrivateSupportCard } from "@/components/SupportCard";
import { AgreementPoints, StageProgress } from "@/components/room/AgreementPoints";
import { EndRequest, LeaveButton, LeftScreen } from "@/components/room/Ending";
import { WaitingRoom, type Seat } from "@/components/room/WaitingRoom";
import { IntakePartnerStatusBanner } from "@/components/IntakePartnerStatusBanner";
import { ShareInviteLinks } from "@/components/ShareInviteLinks";
import { SessionFeedback } from "@/components/feedback/SessionFeedback";
import { SaveRoomBanner } from "@/components/account/SaveRoomBanner";
import type {
  AdvancedInsightReport,
  ClientPoint,
  GuideStage,
  InsightCard,
  IntakeMessage,
  Participant,
  PaymentProductType,
  ResolutionGeneration,
  Room,
  RoomCredits,
  RoomEntitlements,
  RoomRiskState,
  SharedMediatedMessage,
  SessionDebrief, ParticipantFeedback, ClientFacilitatorTurn,
} from "@/lib/types";
import { useRoomUiStore } from "@/stores/room-ui-store";
import {
  CheckCircle2,
  FileText,
  Loader2,
  Lock,
  SlidersHorizontal,
  UserPlus,
} from "lucide-react";
import { WarmPageFrame } from "@/components/WarmPageFrame";
import { useBridgeLocale } from "@/components/i18n/BridgeLocaleProvider";

type RoomPayload = {
  room: Room;
  me?: Participant;
  participants?: Participant[];
  /** Other participant(s) — intakeCompleted drives in-app “background session” notices. */
  others?: { id: string; displayName: string; intakeCompleted: boolean; left: boolean }[];
  myIntake?: IntakeMessage[];
  myInsights?: InsightCard[];
  sharedMessages?: SharedMediatedMessage[];
  facilitatorTurns?: ClientFacilitatorTurn[];
  guide?: { stage: GuideStage; after?: string; professional: boolean };
  points?: ClientPoint[];
  canBegin?: boolean;
  hostId?: string;
  readyCount?: number;
  writerCount?: number;
  mySeatSaved?: boolean;
  debrief?: SessionDebrief;
  myFeedback?: ParticipantFeedback;
  followUpDueAt?: string;
  riskLevel?: RoomRiskState["level"];
  mySafetySupport?: boolean;
  credits?: RoomCredits;
  entitlements?: RoomEntitlements;
  isBusiness?: boolean;
  messagesRemaining?: number | null;
  resolutionOutputs?: ResolutionGeneration[];
  latestInsightReport?: AdvancedInsightReport;
  /** See `lib/free-mode.ts` — when true the client hides credit/paywall UI. */
  freeMode?: boolean;
};

export default function RoomPage() {
  const params = useParams<{ roomId: string }>();
  const router = useRouter();
  const rawId = params?.roomId ?? "";
  const { t } = useBridgeLocale();

  const [data, setData] = useState<RoomPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [paywallProduct, setPaywallProduct] = useState<PaymentProductType | null>(null);
  // Insights/monetization are tucked away by default so the chat UI is not cluttered.
  const [showOptions, setShowOptions] = useState(false);

  /**
   * Session comes from localStorage so we MUST NOT read it during SSR or the
   * first client render (that causes a hydration mismatch: server renders the
   * "no session" card, client immediately renders the loading state).
   * Start null on both sides, then resolve after mount.
   */
  const [session, setSession] = useState<BridgeSession | null>(null);
  const [askingEnd, setAskingEnd] = useState(false);
  const [sessionReady, setSessionReady] = useState(false);
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      let s = loadSession(rawId);
      if (!s) {
        // New device, but signed in: the server knows which side is ours.
        const info = await fetchSeat(rawId);
        s = info && adoptSeat(info);
      }
      if (cancelled) return;
      setSession(s);
      setSessionReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [rawId]);

  const resetUi = useRoomUiStore((s) => s.reset);

  const refresh = useCallback(async () => {
    if (!session) return;
    const res = await roomFetch(rawId,
      `/api/rooms/${encodeURIComponent(rawId)}?participantId=${encodeURIComponent(session.participantId)}`,
      { cache: "no-store" }
    );
    const json = (await res.json()) as RoomPayload & { error?: string; code?: string };
    if (res.status === 403 && json.code === "NOT_PARTICIPANT") {
      // This device's saved seat is no longer valid: fall back to the
      // "you're not in this room yet" screen instead of a raw error.
      clearSession(rawId);
      const info = await fetchSeat(rawId);
      const mine = info && adoptSeat(info);
      setSession(mine);
      if (mine) return;
      setData(null);
      return;
    }
    if (!res.ok) throw new Error(json.error ?? "Could not load room.");
    setData(json);
  }, [rawId, session]);

  useEffect(() => {
    if (!sessionReady) return;
    let cancelled = false;
    (async () => {
      if (!session) {
        setLoading(false);
        return;
      }
      try {
        await refresh();
        setError(null);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Error");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refresh, session, sessionReady]);

  useEffect(() => {
    resetUi();
  }, [rawId, resetUi]);

  useEffect(() => {
    if (data?.me?.translationMode) {
      useRoomUiStore.getState().setTranslationMode(data.me.translationMode);
    }
  }, [data?.me?.translationMode]);

  /**
   * Soft updates until the conversation is over, so people see at once when
   * someone joins, becomes ready, writes, or asks to finish.
   */
  useEffect(() => {
    if (!session) return;
    const status = data?.room?.status;
    // Still typing in the private chat: no need to refresh often.
    const inIntake = !data?.me?.intakeCompleted;
    // Live conversation: poll quickly so the other person's messages and
    // Bridge's guiding turns appear without a reload.
    if (!status) return;
    const tick = window.setInterval(
      () => {
        // Offline for a moment: keep what is on screen, the next tick tries again.
        refresh().catch(() => undefined);
      },
      status === "completed" ? 60_000 : inIntake ? 12_000 : 3_000
    );
    return () => window.clearInterval(tick);
  }, [data?.room?.status, data?.me?.intakeCompleted, refresh, session]);

  /**
   * Detect *new* participants between polls and surface a toast. We seed the
   * baseline on first load (so pre-existing others don't spam toasts), then
   * compare ids on every subsequent snapshot.
   */
  const knownOtherIdsRef = useRef<Set<string> | null>(null);
  const [joinToasts, setJoinToasts] = useState<RoomJoinToast[]>([]);
  useEffect(() => {
    const others = data?.others;
    if (!others) return;
    const currentIds = new Set(others.map((o) => o.id));
    const prior = knownOtherIdsRef.current;
    if (!prior) {
      knownOtherIdsRef.current = currentIds;
      return;
    }
    const arrived = others.filter((o) => !prior.has(o.id));
    if (arrived.length > 0) {
      const toast: RoomJoinToast = {
        id: `join-${Date.now()}-${arrived.map((a) => a.id).join("-")}`,
        names: arrived.map((a) => a.displayName || "Someone"),
      };
      setJoinToasts((ts) => [...ts, toast]);
      // Flash the document title when the tab is backgrounded so the creator
      // notices even without the window focused. Reverts on next navigation.
      if (typeof document !== "undefined" && document.hidden) {
        const original = document.title;
        document.title = `• ${toast.names.join(", ")} joined — Bridge`;
        const revert = () => {
          document.title = original;
          document.removeEventListener("visibilitychange", revert);
        };
        document.addEventListener("visibilitychange", revert);
      }
      // Auto-dismiss after 8s.
      window.setTimeout(() => {
        setJoinToasts((ts) => ts.filter((t) => t.id !== toast.id));
      }, 8_000);
    }
    knownOtherIdsRef.current = currentIds;
  }, [data?.others]);

  const dismissToast = useCallback((id: string) => {
    setJoinToasts((ts) => ts.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || !session) return;
    const params = new URLSearchParams(window.location.search);
    const sid = params.get("checkout_session_id");
    const unlocked = params.get("unlocked");
    if (!sid && !unlocked) return;

    (async () => {
      try {
        if (sid) {
          await fetch("/api/payments/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ sessionId: sid }),
          });
        }
        window.history.replaceState({}, "", `/room/${encodeURIComponent(rawId)}`);
        await refresh();
      } catch {
        /* ignore */
      }
    })();
  }, [rawId, refresh, session]);

  if (!sessionReady || loading || (session && !data?.room)) {
    return (
      <WarmPageFrame contentVeil="solid">
        <main className="flex min-h-svh flex-col items-center justify-center gap-3 px-4 py-20 text-center text-sm text-bridge-stone">
          <Loader2 className="h-6 w-6 animate-spin text-bridge-sage motion-reduce:animate-none" aria-hidden />
          <p>{t.room.loading}</p>
        </main>
      </WarmPageFrame>
    );
  }

  if (!session) {
    /**
     * Someone (usually the person who was sent the host's /room/<id> URL) is
     * here without a local session. Send them to /join with the room id
     * pre-filled — the join API accepts either invite code or room id so
     * this "just works" whether the URL was a share link or a copy of the
     * host's address bar.
     */
    const joinHref = rawId ? `/join?code=${encodeURIComponent(rawId)}` : "/join";
    return (
      <WarmPageFrame contentVeil="solid">
        <main className="min-h-svh px-4 py-16">
          <Card className="mx-auto max-w-lg shadow-bridge-lift">
            <CardContent className="space-y-4 p-6 text-sm leading-relaxed text-bridge-stone sm:p-8">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-bridge-honey text-bridge-sage">
                <Lock className="h-5 w-5" aria-hidden />
              </span>
              <p className="text-base font-medium text-bridge-ink">{t.room.noSessionBody1}</p>
              <p>{t.room.noSessionBody2}</p>
              <div className="flex flex-wrap gap-2">
                <Button asChild>
                  <Link href={`/signin?next=${encodeURIComponent(`/room/${rawId}`)}`}>{t.account.returnButton}</Link>
                </Button>
                <Button asChild variant="secondary">
                  <Link href={joinHref}>{t.room.noSessionButton}</Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        </main>
      </WarmPageFrame>
    );
  }

  if (!data?.room) {
    return null;
  }

  if (error) {
    return (
      <WarmPageFrame contentVeil="solid">
        <main className="min-h-svh px-4 py-20 text-center text-sm text-red-700">
          {error}
        </main>
      </WarmPageFrame>
    );
  }

  const room = data.room;
  const joinCap = room.maxParticipants ?? 2;
  const participants: Participant[] = data.participants?.length
    ? data.participants
    : data.me
      ? [data.me]
      : [];

  const myId = session.participantId;
  const seats: Seat[] = participants.map((p) => ({ ...p, left: Boolean(p.leftAt) }));
  const gone = seats.filter((s) => s.left && s.id !== myId);
  const alone = seats.filter((s) => !s.left && s.intakeCompleted).length < 2;
  const ended = room.status === "completed";
  const live = room.status === "active" || room.status === "paused";
  const inPrivateChat = !ended && Boolean(data.me && !data.me.leftAt && !data.me.intakeCompleted);

  const entitlements: RoomEntitlements = data.entitlements ?? {
    unlimitedMessages: false,
    businessMode: false,
  };
  const credits: RoomCredits = data.credits ?? {
    resolution: 0,
    insightReport: 0,
    prepareConversation: 0,
  };
  const resolutionOutputs = data.resolutionOutputs ?? [];
  const isBusinessRoom = data.isBusiness ?? false;
  const msgsLeft = data.messagesRemaining;
  const atMessageLimit =
    msgsLeft !== null && msgsLeft !== undefined && msgsLeft <= 0 && !entitlements.unlimitedMessages;

  // Bridge's latest question, if it is for me (or everyone) and I haven't answered since.
  const latestTurn = (data.facilitatorTurns ?? []).at(-1);
  const answeredSince = Boolean(
    latestTurn &&
      (data.sharedMessages ?? []).some((m) => m.sourceParticipantId === myId && m.createdAt > latestTurn.createdAt)
  );
  const myGuidance =
    latestTurn && !answeredSince && !(isStatement(latestTurn.move) && !latestTurn.addressedTo) && (!latestTurn.addressedTo || latestTurn.addressedTo === myId)
      ? { question: latestTurn.text, toEveryone: !latestTurn.addressedTo, hint: latestTurn.myHint }
      : undefined;

  async function beginMediation() {
    const res = await roomFetch(rawId, `/api/rooms/${encodeURIComponent(rawId)}/begin`, { method: "POST" });
    if (!res.ok) {
      const j = (await res.json()) as { error?: string };
      throw new Error(j.error ?? "Could not begin.");
    }
    await refresh();
  }

  return (
    <WarmPageFrame contentVeil="solid">
    <main className="min-h-svh">
      <RoomJoinToasts toasts={joinToasts} onDismiss={dismissToast} />
      <PaywallModal
        open={paywallProduct !== null}
        product={paywallProduct}
        roomId={rawId}
        participantId={myId}
        onClose={() => setPaywallProduct(null)}
      />
      <RoomHeader room={room} participantCount={seats.filter((s) => !s.left).length} />
      <SaveRoomBanner roomId={rawId} saved={Boolean(data.mySeatSaved)} />
      {data.mySafetySupport && <PrivateSupportCard roomId={rawId} />}

      {data.me?.leftAt && !ended && <LeftScreen roomId={rawId} onChange={refresh} />}

      {inPrivateChat && (
        <div className="mx-auto grid max-w-6xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:py-8">
          <div className="min-w-0 space-y-4">
            {live ? (
              <p className="rounded-xl border border-bridge-sage/25 bg-bridge-honey p-4 text-sm text-bridge-ink" role="status">
                {t.room.waiting.alreadyTalking}
              </p>
            ) : (
              <IntakePartnerStatusBanner me={data.me} others={(data.others ?? []).filter((o) => !o.left)} />
            )}
            {live && <EndRequest room={room} seats={seats} myId={myId} asking={false} onCloseAsking={() => undefined} onChange={refresh} />}
            <IntakeChat
              roomId={rawId}
              participantId={myId}
              initialMessages={data.myIntake ?? []}
              onUpdate={refresh}
            />
            <LeaveButton roomId={rawId} onChange={refresh} />
          </div>

          <aside className="space-y-4 lg:sticky lg:top-36">
            {participants.length < joinCap && (
              <div className="rounded-xl border border-bridge-mist bg-white p-5 shadow-bridge">
                <p className="mb-4 flex items-center gap-2 font-semibold text-bridge-ink">
                  <UserPlus className="h-4 w-4 text-bridge-sage" aria-hidden />
                  {t.room.intake.inviteTitle}
                </p>
                <ShareInviteLinks inviteCode={room.inviteCode} />
                {joinCap > 2 && (
                  <p className="mt-3 text-xs text-bridge-stone">
                    {t.room.intake.joinedCountSuffix
                      .replace("{n}", String(participants.length))
                      .replace("{cap}", String(joinCap))}
                  </p>
                )}
              </div>
            )}
          </aside>
        </div>
      )}

      {data.me && !data.me.leftAt && data.me.intakeCompleted && !live && !ended && (
        <>
          <WaitingRoom
            room={room}
            seats={seats}
            myId={myId}
            readyCount={data.readyCount ?? 0}
            canBegin={Boolean(data.canBegin)}
            hostName={seats.find((s) => s.id === data.hostId)?.displayName}
            onBegin={beginMediation}
          />
          <div className="pb-10 text-center">
            <LeaveButton roomId={rawId} onChange={refresh} />
          </div>
        </>
      )}

      {live && data.me?.intakeCompleted && !data.me.leftAt && (
        <div className="mx-auto max-w-6xl space-y-4 px-4 py-6 sm:px-6 lg:py-8">
          {data.riskLevel && <SafetySignalsBanner level={data.riskLevel} />}

          {/* Orientation bar: what this page does, plus the session actions. */}
          <div className={`mx-auto flex w-full flex-col gap-3 sm:flex-row sm:items-center sm:justify-between ${showOptions ? "" : "max-w-3xl"}`}>
            <div className="min-w-0">
              <h2 className="text-lg font-semibold text-bridge-ink">{t.room.sharedSession.title}</h2>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => setShowOptions((v) => !v)}
                aria-expanded={showOptions}
              >
                <SlidersHorizontal aria-hidden />
                {showOptions ? t.room.sharedSession.lessOptions : t.room.sharedSession.moreOptions}
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => setAskingEnd(true)}>
                <FileText aria-hidden />
                {t.room.end.button}
              </Button>
              <LeaveButton roomId={rawId} onChange={refresh} />
            </div>
          </div>

          {data.guide && <StageProgress stage={data.guide.stage} />}

          <EndRequest
            room={room}
            seats={seats}
            myId={myId}
            asking={askingEnd}
            onCloseAsking={() => setAskingEnd(false)}
            onChange={refresh}
          />
          {gone.length > 0 && (
            <p className="mx-auto w-full max-w-3xl rounded-xl border border-bridge-mist bg-white p-4 text-sm text-bridge-ink" role="status">
              {t.room.leave.othersLeft.replace("{names}", () => gone.map((s) => s.displayName).join(", "))}
              {alone && <> {t.room.leave.alone}</>}
            </p>
          )}

          {/* Two columns only while the options sidebar is open; otherwise the
              chat is a single centered column instead of 2/3 width + a blank third. */}
          <div
            className={
              showOptions
                ? "grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]"
                : "mx-auto grid w-full max-w-3xl gap-4"
            }
          >
            {/* Main column: thread first, composer below. Classic chat ordering. */}
            <div className="order-1 space-y-4">
              <SharedThread
                roomId={rawId}
                viewerParticipantId={myId}
                messages={data.sharedMessages ?? []}
                participants={participants}
                turns={data.facilitatorTurns ?? []}
                handled={data.guide?.after}
              />
              {Boolean(data.points?.length) && (
                <AgreementPoints roomId={rawId} points={data.points!} professional={Boolean(data.guide?.professional)} onChange={refresh} />
              )}
              {!alone && <PrivateComposer
                roomId={rawId}
                participantId={myId}
                messageBlocked={atMessageLimit}
                onMessageBlocked={() => setPaywallProduct("extend_session")}
                onSent={refresh}
                guidance={myGuidance}
              />}
            </div>

            {/* Side column: collapsed by default so the chat isn't cluttered. */}
            {showOptions && (
              <aside className="order-2 space-y-4">
                <MonetizationPanel
                  roomId={rawId}
                  participantId={myId}
                  writerCount={data.writerCount ?? 0}
                  sharedCount={data.sharedMessages?.length ?? 0}
                  riskLevel={data.riskLevel}
                  credits={credits}
                  entitlements={entitlements}
                  isBusiness={isBusinessRoom}
                  messagesRemaining={msgsLeft ?? null}
                  resolutionOutputs={resolutionOutputs}
                  latestInsightReport={data.latestInsightReport}
                  freeMode={data.freeMode ?? false}
                  onPaywall={(p) => setPaywallProduct(p)}
                  onRefresh={refresh}
                />
                <InsightPanel cards={data.myInsights ?? []} />
              </aside>
            )}
          </div>
        </div>
      )}

      {room.status === "completed" && data.debrief && (
        <div className="mx-auto max-w-3xl space-y-6 px-4 py-10 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-bridge-honey text-bridge-sage">
              <FileText className="h-5 w-5" aria-hidden />
            </span>
            <h2 className="text-2xl font-semibold tracking-tight text-bridge-ink">{t.room.debrief.title}</h2>
          </div>
          {data.debrief.oneSided ? (
            <p className="rounded-xl border border-bridge-mist bg-white p-5 text-sm leading-relaxed text-bridge-stone shadow-bridge" data-testid="one-sided">
              {t.room.debrief.oneSided}
            </p>
          ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {Boolean(data.debrief.agreed?.length) && (
              <section className="rounded-xl border border-bridge-sage/30 bg-bridge-honey p-5 sm:col-span-2">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-bridge-sage">
                  <CheckCircle2 className="h-4 w-4" aria-hidden />
                  {t.room.debrief.agreed}
                </h3>
                <ul className="mt-2 list-disc space-y-1 ps-5 text-[0.9375rem] leading-relaxed text-bridge-ink">
                  {data.debrief.agreed!.map((x) => (
                    <li key={x} dir="auto">{x}</li>
                  ))}
                </ul>
              </section>
            )}
            {Boolean(data.debrief.stillOpen?.length) && (
              <section className="rounded-xl border border-bridge-mist bg-white p-5 shadow-bridge sm:col-span-2">
                <h3 className="text-sm font-semibold text-bridge-ink">{t.room.debrief.stillOpen}</h3>
                <ul className="mt-2 list-disc space-y-1 ps-5 text-sm leading-relaxed text-bridge-stone">
                  {data.debrief.stillOpen!.map((x) => (
                    <li key={x} dir="auto">{x}</li>
                  ))}
                </ul>
              </section>
            )}
            {data.debrief.whatEachSideNeeds.length > 0 && <section className="rounded-xl border border-bridge-mist bg-white p-5 shadow-bridge">
              <h3 className="text-sm font-semibold text-bridge-ink">{t.room.debrief.whatEachSideNeeds}</h3>
              <ul className="mt-3 space-y-2 text-sm leading-relaxed text-bridge-stone">
                {data.debrief.whatEachSideNeeds.map((x) => (
                  <li key={x} className="flex gap-2">
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-bridge-sage" aria-hidden />
                    {x}
                  </li>
                ))}
              </ul>
            </section>}
            {data.debrief.misunderstandings.length > 0 && <section className="rounded-xl border border-bridge-mist bg-white p-5 shadow-bridge">
              <h3 className="text-sm font-semibold text-bridge-ink">{t.room.debrief.misunderstandings}</h3>
              <ul className="mt-3 space-y-2 text-sm leading-relaxed text-bridge-stone">
                {data.debrief.misunderstandings.map((x) => (
                  <li key={x} className="flex gap-2">
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" aria-hidden />
                    {x}
                  </li>
                ))}
              </ul>
            </section>}
            {data.debrief.coreStruggle && <section className="rounded-xl border border-bridge-mist bg-white p-5 shadow-bridge sm:col-span-2">
              <h3 className="text-sm font-semibold text-bridge-ink">{t.room.debrief.coreStruggle}</h3>
              <p className="mt-2 text-sm leading-relaxed text-bridge-stone">{data.debrief.coreStruggle}</p>
            </section>}
            <section className="rounded-xl border border-bridge-sage/30 bg-bridge-honey p-5 sm:col-span-2">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-bridge-sage">
                <CheckCircle2 className="h-4 w-4" aria-hidden />
                {t.room.debrief.bestNextStep}
              </h3>
              <p className="mt-2 text-[0.9375rem] leading-relaxed text-bridge-ink">{data.debrief.bestNextStep}</p>
            </section>
            <p className="text-xs text-bridge-stone sm:col-span-2">
              {t.points.notLegal} {data.debrief.professional && t.points.professional}
            </p>
          </div>
          )}
          <SessionFeedback
            roomId={rawId}
            roomTitle={room.title}
            participantId={myId}
            initial={data.myFeedback ?? {}}
            followUpDueAt={data.followUpDueAt}
            points={(data.points ?? []).filter((p) => p.status === "final")}
            onReopened={refresh}
          />
          <Button type="button" onClick={() => router.push("/create")}>
            {t.room.debrief.startNewRoom}
          </Button>
        </div>
      )}


    </main>
    </WarmPageFrame>
  );
}
