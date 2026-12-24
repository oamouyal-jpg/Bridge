"use client";

import { roomFetch } from "@/lib/bridge-session";
import { useEffect, useRef, useState } from "react";
import { Compass, Lightbulb, MessagesSquare, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ListenButton } from "@/components/ListenButton";
import { MessageRating } from "@/components/feedback/MessageRating";
import { useBridgeLocale } from "@/components/i18n/BridgeLocaleProvider";
import { localeToHtmlLang } from "@/lib/i18n";
import { cn, formatTime } from "@/lib/utils";
import type { ClientFacilitatorTurn, Participant, SharedMediatedMessage } from "@/lib/types";

/** Bridge says something to everyone without asking for an answer. */
export const isStatement = (move: ClientFacilitatorTurn["move"]) => ["draft", "wrap", "pause", "safety"].includes(move);

type Perspective = {
  underneath: string;
  likelyNeed: string;
  suggestion: string;
};

export function SharedThread({
  roomId,
  viewerParticipantId,
  messages,
  participants,
  turns = [],
  handled,
}: {
  roomId: string;
  viewerParticipantId: string;
  messages: SharedMediatedMessage[];
  participants: Participant[];
  /** Bridge's guiding turns, interleaved with the messages by time. */
  turns?: ClientFacilitatorTurn[];
  /** The last message Bridge has dealt with. It may have chosen to say nothing. */
  handled?: string;
}) {
  const { t, locale } = useBridgeLocale();
  const names = Object.fromEntries(participants.map((p) => [p.id, p.displayName]));

  // Per-message perspective state: messageId → result | "loading" | error.
  const [perspectives, setPerspectives] = useState<
    Record<string, { status: "loading" } | { status: "ready"; data: Perspective } | { status: "error"; message: string }>
  >({});
  const [openId, setOpenId] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  // Keep the newest message in view as the conversation grows.
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, turns.length]);

  // One timeline: people's messages and Bridge's turns, oldest first.
  const timeline = [
    ...messages.map((m) => ({ kind: "message" as const, at: m.createdAt, m })),
    ...turns.map((turn) => ({ kind: "turn" as const, at: turn.createdAt, turn })),
  ].sort((a, b) => a.at.localeCompare(b.at));
  const last = timeline.at(-1);
  // A message nobody has responded to yet: Bridge is working on its turn.
  const bridgeThinking = last?.kind === "message" && last.m.id !== handled && Date.now() - new Date(last.at).getTime() < 90_000;

  async function loadPerspective(messageId: string) {
    setOpenId(messageId);
    if (perspectives[messageId]?.status === "ready") return;
    setPerspectives((prev) => ({ ...prev, [messageId]: { status: "loading" } }));
    try {
      const res = await roomFetch(roomId, 
        `/api/rooms/${encodeURIComponent(roomId)}/messages/${encodeURIComponent(messageId)}/perspective`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ readerParticipantId: viewerParticipantId }),
        }
      );
      const data = (await res.json()) as { perspective?: Perspective; error?: string };
      if (!res.ok || !data.perspective) {
        throw new Error(data.error ?? "Could not read context.");
      }
      setPerspectives((prev) => ({
        ...prev,
        [messageId]: { status: "ready", data: data.perspective! },
      }));
    } catch (e) {
      setPerspectives((prev) => ({
        ...prev,
        [messageId]: {
          status: "error",
          message: e instanceof Error ? e.message : "Could not read context.",
        },
      }));
    }
  }

  function deliveryLabel(mode?: SharedMediatedMessage["deliveryMode"]): string {
    switch (mode) {
      case "sender_original":
        return t.sharedThread.originalTag;
      case "mediated_edited":
        return t.sharedThread.editedTag;
      case "mediated":
      default:
        return t.sharedThread.mediatedTag;
    }
  }

  return (
    <section className="overflow-hidden rounded-xl border border-bridge-mist bg-white shadow-bridge">
      <header className="flex items-center justify-between gap-2 border-b border-bridge-mist px-5 py-3.5">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-bridge-ink">
          <MessagesSquare className="h-4 w-4 text-bridge-sage" aria-hidden />
          {t.sharedThread.heading}
        </h2>
        {messages.length > 0 && (
          <span className="rounded-full bg-bridge-sand px-2 py-0.5 text-xs font-medium tabular-nums text-bridge-stone">
            {messages.length}
          </span>
        )}
      </header>
      <div
        ref={scrollRef}
        className="max-h-[min(60vh,560px)] min-h-[240px] space-y-4 overflow-y-auto bg-bridge-cream/60 px-4 py-5 sm:px-5"
        aria-live="polite"
      >
        {timeline.length === 0 && (
          <div className="flex min-h-[200px] flex-col items-center justify-center gap-3 px-4 text-center text-sm leading-relaxed text-bridge-stone">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-bridge-sage shadow-sm ring-1 ring-bridge-mist">
              <MessagesSquare className="h-5 w-5" aria-hidden />
            </span>
            <p className="max-w-sm">{t.room.sharedSession.waitingForOther}</p>
          </div>
        )}
        {timeline.map((item) => {
          if (item.kind === "turn") {
            const turn = item.turn;
            const toMe = turn.addressedTo === viewerParticipantId;
            const who = !turn.addressedTo
              ? isStatement(turn.move)
                ? t.guide.label
                : t.guide.askingEveryone
              : toMe
                ? t.guide.askingYou
                : t.guide.askingName.replace("{name}", names[turn.addressedTo] ?? "—");
            return (
              <article key={turn.id} className="mx-auto w-full max-w-[92%]">
                <div
                  className={cn(
                    "rounded-xl border px-4 py-3",
                    toMe ? "border-bridge-sage/40 bg-bridge-honey shadow-sm" : "border-bridge-mist bg-white/80"
                  )}
                >
                  <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-bridge-sage">
                    <Compass className="h-3.5 w-3.5" aria-hidden />
                    {who}
                  </p>
                  <p className="whitespace-pre-wrap text-[0.9375rem] leading-relaxed text-bridge-ink" dir="auto">
                    {turn.text}
                  </p>
                  {Boolean(turn.options?.length) && (
                    <div className="mt-3 rounded-lg border border-dashed border-bridge-sage/40 bg-white p-3" data-testid="suggestions">
                      <p className="text-xs font-medium text-bridge-stone">{t.guide.suggestions}</p>
                      <ul className="mt-2 list-disc space-y-1.5 ps-5 text-sm leading-relaxed text-bridge-ink">
                        {turn.options!.map((o) => (
                          <li key={o} dir="auto">{o}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </article>
            );
          }
          const m = item.m;
          const mine = m.sourceParticipantId === viewerParticipantId;
          const perspective = perspectives[m.id];
          const open = openId === m.id;
          const name = mine ? t.sharedThread.you : names[m.sourceParticipantId] ?? "—";
          return (
            <article key={m.id} className={cn("flex flex-col", mine ? "items-end" : "items-start")}>
              <p className="mb-1 flex items-center gap-2 px-1 text-xs text-bridge-stone">
                <span className="font-semibold text-bridge-ink">{name}</span>
                <span aria-hidden>·</span>
                <time dateTime={m.createdAt}>{formatTime(m.createdAt, localeToHtmlLang(locale))}</time>
              </p>
              <div
                dir="auto"
                className={cn(
                  "max-w-[88%] whitespace-pre-wrap rounded-2xl px-4 py-3 text-[0.9375rem] leading-relaxed",
                  mine
                    ? "rounded-br-md bg-bridge-ink text-white rtl:rounded-bl-md rtl:rounded-br-2xl"
                    : "rounded-bl-md border border-bridge-mist bg-white text-bridge-ink shadow-sm rtl:rounded-bl-2xl rtl:rounded-br-md"
                )}
              >
                {m.mediatedContent}
              </div>
              <div className={cn("mt-1.5 flex flex-wrap items-center gap-1.5 px-1 text-xs", mine && "justify-end")}>
                <span
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium",
                    m.deliveryMode === "sender_original"
                      ? "bg-amber-50 text-amber-800 ring-1 ring-amber-200"
                      : "bg-bridge-honey text-bridge-sage ring-1 ring-bridge-sage/20"
                  )}
                >
                  {m.deliveryMode !== "sender_original" && <Sparkles className="h-3 w-3" aria-hidden />}
                  {deliveryLabel(m.deliveryMode)}
                </span>
                <ListenButton roomId={roomId} messageId={m.id} />
                {!mine && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-xs font-medium text-bridge-stone hover:text-bridge-sage"
                    onClick={() => void loadPerspective(m.id)}
                    aria-expanded={open}
                  >
                    <Lightbulb className="h-3.5 w-3.5" aria-hidden />
                    {t.sharedThread.readWithContext}
                  </Button>
                )}
                {!mine && m.deliveryMode !== "sender_original" && (
                  <MessageRating roomId={roomId} participantId={viewerParticipantId} messageId={m.id} initial={m.myRating} />
                )}
              </div>

              {!mine && open && (
                <div className="mt-2 w-full max-w-[88%] rounded-xl border border-bridge-sage/25 bg-bridge-honey p-4 text-sm leading-relaxed text-bridge-ink">
                  <div className="flex items-center justify-between gap-2">
                    <p className="flex items-center gap-1.5 font-semibold text-bridge-sage">
                      <Lightbulb className="h-4 w-4" aria-hidden />
                      {t.sharedThread.contextHeading}
                    </p>
                    <button
                      type="button"
                      className="rounded-md px-1.5 text-xs font-medium text-bridge-stone hover:text-bridge-ink"
                      onClick={() => setOpenId(null)}
                    >
                      {t.sharedThread.contextClose}
                    </button>
                  </div>
                  {!perspective || perspective.status === "loading" ? (
                    <p className="mt-2 text-bridge-stone">{t.sharedThread.contextLoading}</p>
                  ) : perspective.status === "error" ? (
                    <p className="mt-2 text-red-700">{perspective.message}</p>
                  ) : (
                    <div className="mt-2 space-y-2">
                      <p>{perspective.data.underneath}</p>
                      <p>{perspective.data.likelyNeed}</p>
                      <p className="italic text-bridge-stone">{perspective.data.suggestion}</p>
                    </div>
                  )}
                </div>
              )}
            </article>
          );
        })}
        {bridgeThinking && (
          <p className="flex items-center justify-center gap-2 text-xs text-bridge-stone" role="status">
            <Compass className="h-3.5 w-3.5 animate-pulse text-bridge-sage" aria-hidden />
            {t.guide.thinking}
          </p>
        )}
      </div>
    </section>
  );
}
