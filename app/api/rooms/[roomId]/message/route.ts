import { steeringBlocked } from "@/lib/guide/points";
import { isAuthorizedParticipant } from "@/lib/participant-auth";
import { sharedThreadText } from "@/lib/shared-context";
import { nanoid } from "nanoid";
import { after, NextResponse } from "next/server";
import { isGroupMediationRoom, rosterDisplayLines } from "@/lib/group-mediation";
import { getRequestLocale } from "@/lib/i18n/server-locale";
import { getMessages } from "@/lib/i18n";
import { hasEnoughPeople, isReady } from "@/lib/readiness";
import { generateInsightCards } from "@/lib/insight-service";
import { mediatePrivateMessage } from "@/lib/mediation-service";
import { runRealityCheck } from "@/lib/reality-check-service";
import {
  getAggregate,
  resolveRoomIdFromCode,
  setParticipantTranslationMode,
} from "@/lib/room-service";
import { migrateMonetizationFields } from "@/lib/entitlements";
import { canSendMediatedMessage } from "@/lib/limits";
import { analyzeSafetySignals } from "@/lib/safety-signals-service";
import { rateLimited } from "@/lib/rate-limit";
import { noteSafety, screenPrivateMessage } from "@/lib/safety-service";
import { saveRoomAggregate } from "@/lib/store";
import { maybeDistill, recordLearningEvent } from "@/lib/learning/lessons";
import { runFacilitatorTurn } from "@/lib/facilitator-service";
import type {
  MessageAnalysis,
  PrivateRawMessage,
  SharedMediatedMessage,
  TranslationMode,
} from "@/lib/types";

export async function POST(
  request: Request,
  context: { params: Promise<{ roomId: string }> }
) {
  try {
    const { roomId: raw } = await context.params;
    const id = resolveRoomIdFromCode(raw) ?? raw;
    const agg = getAggregate(id);
    if (!agg) return NextResponse.json({ error: "Room not found." }, { status: 404 });

    if (agg.room.status !== "active") {
      return NextResponse.json(
        { error: "Mediation is not active yet." },
        { status: 400 }
      );
    }

    migrateMonetizationFields(agg);
    if (!canSendMediatedMessage(agg)) {
      return NextResponse.json(
        {
          error: "You’ve reached the free session limit for mediated messages.",
          code: "MESSAGE_LIMIT",
          limitReached: true,
        },
        { status: 402 }
      );
    }

    const body = (await request.json()) as {
      participantId?: string;
      content?: string;
      translationMode?: TranslationMode;
      /**
       * When true, run safety + rewrite + fairness notes and RETURN the mediated
       * text without persisting anything. The client then asks the sender to
       * confirm, edit, or override before committing. Emotional-safety gate.
       */
      preview?: boolean;
      /**
       * When present on a commit call, persist this text as the shared
       * mediated message verbatim (the sender has seen and approved it, or
       * chose their own wording). Still screened for safety on the raw.
       */
      overrideMediated?: string;
      /** Delivery provenance for the override path. Defaults to "mediated". */
      deliveryMode?: "mediated" | "mediated_edited" | "sender_original";
      /** Pre-computed analysis/intent/risk from a prior preview call. Optional. */
      analysis?: MessageAnalysis;
      detectedIntent?: string;
      escalationRisk?: number;
      /** The rewrite Bridge proposed in the preview, so we can learn whether it was kept. */
      proposedMediated?: string;
    };

    const participantId = body.participantId ?? "";
    const content = (body.content ?? "").trim();
    if (!isAuthorizedParticipant(request, agg, participantId)) {
      return NextResponse.json({ error: "Invalid participant." }, { status: 403 });
    }
    const participant = agg.participants.get(participantId)!;
    if (!content) {
      return NextResponse.json({ error: "Message is required." }, { status: 400 });
    }

    if (participant.leftAt) {
      return NextResponse.json({ error: "You left this conversation.", code: "LEFT" }, { status: 403 });
    }
    if (!isReady(agg, participantId)) {
      return NextResponse.json({ error: "Finish your private chat first." }, { status: 400 });
    }
    if (!hasEnoughPeople(agg)) {
      return NextResponse.json({ error: "Nobody else is in this conversation right now.", code: "NOT_ENOUGH_PEOPLE" }, { status: 409 });
    }

    const limited = rateLimited(`write:${participantId}`, 60, 10);
    if (limited) return limited;

    if (body.translationMode) {
      setParticipantTranslationMode(agg, participantId, body.translationMode);
    }

    const mode = body.translationMode ?? participant.translationMode;

    const profile = agg.profiles.get(participantId);
    if (!profile) {
      return NextResponse.json(
        { error: "Finish your private chat first." },
        { status: 400 }
      );
    }

    const groupRoom = isGroupMediationRoom(agg);
    const locale = await getRequestLocale();

    const hasOverride = typeof body.overrideMediated === "string" && body.overrideMediated.trim().length > 0;
    const deliveryMode: "mediated" | "mediated_edited" | "sender_original" =
      body.deliveryMode ?? (hasOverride ? "mediated_edited" : "mediated");

    // The safety screen (always on the original words) and the rewrite are
    // independent, so start them together; safety is applied first. If we end
    // up not needing the rewrite, its rejection is swallowed.
    const safetyP = screenPrivateMessage(content, locale);
    // Words the sender typed over the rewrite are screened as well.
    const editedP = hasOverride && body.overrideMediated!.trim() !== content
      ? screenPrivateMessage(body.overrideMediated!, locale)
      : undefined;
    editedP?.catch(() => undefined);
    const mediatedP = hasOverride
      ? undefined
      : mediatePrivateMessage({
          raw: content,
          question: agg.facilitatorTurns?.findLast((t) => t.addressedTo === participantId)?.text,
          mode,
          room: groupRoom
            ? {
                category: agg.room.category,
                participantCount: agg.participants.size,
                senderDisplayName: participant.displayName,
                senderParticipantId: participantId,
                rosterMarkdown: rosterDisplayLines(agg),
              }
            : undefined,
          locale,
        });
    mediatedP?.catch(() => undefined);

    const original = await safetyP;
    const edited = await editedP;
    const noted = noteSafety(agg, participantId, original);
    if ((edited && noteSafety(agg, participantId, edited)) || noted || agg.steeringStopped) saveRoomAggregate(agg);
    const safety = original.safeToMediate && edited && !edited.safeToMediate ? edited : original;
    if (!safety.safeToMediate) {
      return NextResponse.json(
        {
          ok: false,
          phase: "safety",
          safety,
        },
        { status: 200 }
      );
    }

    // Skip the mediator when the sender has come back from a preview they
    // already approved / edited and passed the text explicitly.
    let mediatedText: string;
    let detectedIntent: string | undefined;
    let escalationRisk: number | undefined;
    let analysis: MessageAnalysis | undefined;

    if (hasOverride || !mediatedP) {
      mediatedText = body.overrideMediated!.trim();
      detectedIntent = body.detectedIntent?.trim() || undefined;
      escalationRisk =
        typeof body.escalationRisk === "number" && !Number.isNaN(body.escalationRisk)
          ? Math.min(10, Math.max(1, body.escalationRisk))
          : undefined;
      // Only keep analysis if the sender is using (possibly lightly edited)
      // mediated content. A "sender_original" delivery intentionally has no
      // mediator analysis since we did not rewrite it.
      if (deliveryMode !== "sender_original" && body.analysis) {
        analysis = body.analysis;
      }
    } else {
      const mediated = await mediatedP;
      mediatedText = mediated.mediatedMessage;
      detectedIntent = mediated.detectedIntent;
      escalationRisk = mediated.escalationRisk;
      analysis = mediated.analysis;

      // Preview-only: return what would be shared, persist nothing. The raw
      // draft is not stored until the sender commits, so a cancelled preview
      // leaves no trace in the room aggregate.
      if (body.preview) {
        // No writing tips once someone may be unsafe: a remark about pressure could alert the person behind it.
        // Warnings are about what the other person would read, never about
        // words the rewrite already took out. A failed check costs only the notes.
        const reality = steeringBlocked(agg) ? undefined : await runRealityCheck(mediatedText, groupRoom ? "group" : "pair", locale).catch((err) => {
          console.error("[bridge] fairness notes failed", err);
          return undefined;
        });
        const warnings = (reality?.hasConcern ? reality.flags : []).map(({ title, body }) => ({ title, body }));
        // Two heated drafts in a row: offer a break, to the writer only. The others never learn how a draft sounded.
        const previous = agg.sharedMessages.findLast((m) => m.sourceParticipantId === participantId);
        if ((escalationRisk ?? 0) >= 7 && (previous?.escalationRisk ?? 0) >= 7) {
          const s = getMessages(locale).support;
          warnings.push({ title: s.sharedTitle, body: s.sharedBody });
        }
        if (mediated.addedAmounts?.length) {
          warnings.unshift({ title: getMessages(locale).composer.checkAmount.replace("{amount}", mediated.addedAmounts.join(", ")), body: "" });
        }
        return NextResponse.json({
          ok: true,
          phase: "preview",
          warnings,
          preview: {
            mediated: mediatedText,
            detectedIntent,
            escalationRisk,
            analysis,
          },
        });
      }
    }

    const rawMsg: PrivateRawMessage = {
      id: `pr_${nanoid(12)}`,
      roomId: agg.room.id,
      participantId,
      content,
      createdAt: new Date().toISOString(),
    };
    agg.privateRawMessages.push(rawMsg);

    const shared: SharedMediatedMessage = {
      id: `sm_${nanoid(12)}`,
      roomId: agg.room.id,
      sourceParticipantId: participantId,
      mediatedContent: mediatedText,
      detectedIntent,
      createdAt: new Date().toISOString(),
      escalationRisk,
      analysis,
      deliveryMode,
    };
    agg.sharedMessages.push(shared);
    // The answer to "shall we finish?" was no, and the conversation moved on.
    if (agg.room.endRequest?.declinedBy) agg.room.endRequest = undefined;

    // Persist the shared message first so the other side sees it on their
    // next refresh. The private insight cards and the room risk read are
    // slower AI calls; they run after the response and are saved on top of
    // the latest stored room (not this request's copy, which may be stale).
    saveRoomAggregate(agg);

    // Learn from what the sender did with Bridge's proposal.
    const proposed = body.proposedMediated?.trim();
    if (proposed) {
      const norm = (s: string) => s.replace(/\s+/g, " ").trim();
      const outcome =
        deliveryMode === "sender_original"
          ? "original"
          : norm(proposed) === norm(mediatedText)
            ? "accepted"
            : "edited";
      recordLearningEvent(agg.room.id, {
        type: "rewrite",
        outcome,
        proposed,
        final: outcome === "edited" ? mediatedText : undefined,
        mode,
        locale,
        category: agg.room.category,
      });
    }

    const roomId = agg.room.id;
    const participantLabels = Object.fromEntries(
      [...agg.participants.values()].map((p) => [p.id, p.displayName])
    );
    // Bridge takes its guiding turn in response to this message.
    after(() => runFacilitatorTurn(roomId, { afterMessageId: shared.id, locale }));
    after(async () => {
      if (proposed) await maybeDistill();
      try {
        const [insights, riskState] = await Promise.all([
          generateInsightCards({
            roomId,
            participantId,
            draft: content,
            profile,
            sharedThread: sharedThreadText(agg),
            groupRoom,
            locale,
          }),
          analyzeSafetySignals({
            sharedMessages: agg.sharedMessages,
            participantLabels,
            latestMediated: shared.mediatedContent,
            participantCount: agg.participants.size,
          }),
        ]);
        const latest = getAggregate(roomId);
        if (!latest) return;
        latest.insightsByParticipant.set(participantId, insights);
        latest.riskState = riskState;
        saveRoomAggregate(latest);
      } catch (err) {
        console.error("[bridge] post-send analysis failed", err);
      }
    });

    return NextResponse.json({
      ok: true,
      phase: "mediated",
      sharedMessage: shared,
      insights: agg.insightsByParticipant.get(participantId) ?? [],
      mediationMeta: {
        escalationRisk,
        deliveryMode,
      },
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Could not send message.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
