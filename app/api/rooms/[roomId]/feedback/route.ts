import { after, NextResponse } from "next/server";
import { isAuthorizedParticipant } from "@/lib/participant-auth";
import { isFollowUpDue } from "@/lib/follow-up";
import { maybeDistill, recordLearningEvent } from "@/lib/learning/lessons";
import { getAggregate, resolveRoomIdFromCode } from "@/lib/room-service";
import { saveRoomAggregate } from "@/lib/store";
import type { FollowUpOutcome, MessageRating, ParticipantFeedback, PointCheck } from "@/lib/types";

/**
 * Private feedback that teaches Bridge (see lib/learning/lessons.ts):
 *   - message_rating:    a reader marks a rewritten message helpful / missed
 *   - session_rating:    1–5 stars (+ optional comment) after the summary
 *   - follow_up:         "how are things now?" once the check-in is due
 *   - rewrite_discarded: the sender abandoned Bridge's proposed rewrite
 * Nothing here is ever shown to the other participants.
 */

const MAX_DISCARDS = 20;
const clean = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export async function POST(request: Request, context: { params: Promise<{ roomId: string }> }) {
  const { roomId: raw } = await context.params;
  const id = resolveRoomIdFromCode(raw) ?? raw;
  const agg = getAggregate(id);
  if (!agg) return NextResponse.json({ error: "Room not found." }, { status: 404 });

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const participantId = clean(body.participantId, 64);
  if (!isAuthorizedParticipant(request, agg, participantId)) {
    return NextResponse.json({ error: "Invalid participant." }, { status: 403 });
  }

  agg.feedbackByParticipant ??= {};
  const mine: ParticipantFeedback = (agg.feedbackByParticipant[participantId] ??= {});
  let learned = false;

  switch (body.type) {
    case "message_rating": {
      const rating = body.rating as MessageRating;
      if (rating !== "helpful" && rating !== "missed") {
        return NextResponse.json({ error: "Invalid rating." }, { status: 400 });
      }
      const msg = agg.sharedMessages.find((m) => m.id === body.messageId);
      if (!msg) return NextResponse.json({ error: "Message not found." }, { status: 404 });
      if (msg.sourceParticipantId === participantId) {
        return NextResponse.json({ error: "You can only rate messages sent to you." }, { status: 400 });
      }
      const first = !msg.ratings?.[participantId];
      const changed = msg.ratings?.[participantId] !== rating;
      msg.ratings = { ...msg.ratings, [participantId]: rating };
      // Log the first verdict and genuine changes of mind, not repeated taps.
      if (first || changed) {
        learned = Boolean(
          recordLearningEvent(agg.room.id, {
            type: "message_rating",
            rating,
            text: msg.mediatedContent,
            deliveryMode: msg.deliveryMode,
          })
        );
      }
      break;
    }

    case "session_rating": {
      if (agg.room.status !== "completed") {
        return NextResponse.json({ error: "The session hasn't ended yet." }, { status: 400 });
      }
      const stars = Math.round(Number(body.stars));
      if (!(stars >= 1 && stars <= 5)) return NextResponse.json({ error: "Invalid rating." }, { status: 400 });
      const comment = clean(body.comment, 1000) || undefined;
      const first = !mine.sessionStars;
      mine.sessionStars = stars;
      mine.sessionComment = comment;
      mine.sessionRatedAt = new Date().toISOString();
      if (first) learned = Boolean(recordLearningEvent(agg.room.id, { type: "session_rating", stars, comment }));
      break;
    }

    case "follow_up": {
      if (!isFollowUpDue(agg.room)) {
        return NextResponse.json({ error: "The check-in isn't open yet." }, { status: 400 });
      }
      if (mine.followUp) return NextResponse.json({ error: "Already answered." }, { status: 409 });
      const outcome = body.outcome as FollowUpOutcome;
      if (!["better", "same", "worse"].includes(outcome)) {
        return NextResponse.json({ error: "Invalid answer." }, { status: 400 });
      }
      const note = clean(body.note, 1000) || undefined;
      mine.followUp = { outcome, note, at: new Date().toISOString() };
      learned = Boolean(recordLearningEvent(agg.room.id, { type: "follow_up", outcome, note }));
      break;
    }

    case "point_check": {
      if (!isFollowUpDue(agg.room)) return NextResponse.json({ error: "The check-in isn't open yet." }, { status: 400 });
      const point = agg.agreementPoints?.find((p) => p.id === body.pointId && p.finalAt);
      const happened = body.happened as PointCheck;
      if (!point || !["yes", "partly", "no"].includes(happened)) return NextResponse.json({ error: "Invalid answer." }, { status: 400 });
      mine.points = { ...mine.points, [point.id]: happened };
      break;
    }

    case "rewrite_discarded": {
      const proposed = clean(body.proposed, 1200);
      if (!proposed) return NextResponse.json({ error: "Missing proposal." }, { status: 400 });
      if ((mine.discards ?? 0) >= MAX_DISCARDS) return NextResponse.json({ ok: true });
      mine.discards = (mine.discards ?? 0) + 1;
      learned = Boolean(
        recordLearningEvent(agg.room.id, {
          type: "rewrite",
          outcome: "discarded",
          proposed,
          mode: clean(body.mode, 40) || undefined,
          category: agg.room.category,
        })
      );
      break;
    }

    default:
      return NextResponse.json({ error: "Unknown feedback type." }, { status: 400 });
  }

  saveRoomAggregate(agg);
  if (learned) after(() => maybeDistill());
  return NextResponse.json({ ok: true, myFeedback: mine });
}
