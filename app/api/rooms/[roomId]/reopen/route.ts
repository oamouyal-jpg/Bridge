import { after, NextResponse } from "next/server";
import { runReopenTurn } from "@/lib/facilitator-service";
import { isFollowUpDue } from "@/lib/follow-up";
import { newGuide } from "@/lib/guide/decide";
import { steeringBlocked } from "@/lib/guide/points";
import { getRequestLocale } from "@/lib/i18n/server-locale";
import { requireParticipant } from "@/lib/participant-auth";
import { hasEnoughPeople, isReady, readyIds } from "@/lib/readiness";
import { getAggregate, resolveRoomIdFromCode } from "@/lib/room-service";
import { saveRoomAggregate } from "@/lib/store";

/** At the check-in: talk again about the points that didn't happen. The other points stay agreed. */
export async function POST(request: Request, context: { params: Promise<{ roomId: string }> }) {
  const { roomId: raw } = await context.params;
  const agg = getAggregate(resolveRoomIdFromCode(raw) ?? raw);
  if (!agg) return NextResponse.json({ error: "Room not found." }, { status: 404 });
  const auth = requireParticipant(request, agg);
  if (!auth.ok) return auth.response;
  if (agg.room.status !== "completed" || !isFollowUpDue(agg.room) || !isReady(agg, auth.participantId)) {
    return NextResponse.json({ error: "This can't be reopened now." }, { status: 400 });
  }
  if (!hasEnoughPeople(agg)) {
    return NextResponse.json({ error: "Nobody else is in this conversation right now.", code: "NOT_ENOUGH_PEOPLE" }, { status: 409 });
  }

  const { pointIds } = (await request.json().catch(() => ({}))) as { pointIds?: string[] };
  const again = (agg.agreementPoints ?? []).filter((p) => p.finalAt && Array.isArray(pointIds) && pointIds.includes(p.id));
  if (!again.length) return NextResponse.json({ error: "Choose at least one point." }, { status: 400 });

  for (const p of again) Object.assign(p, { version: p.version + 1, answers: {}, finalAt: undefined, voters: readyIds(agg) });
  // They already heard each other out: go straight to what could work better.
  if (!steeringBlocked(agg)) {
    agg.guide = { ...(agg.guide ?? newGuide()), stage: 5, openRounds: 0, quiet: 0, owe: [], asked: undefined, pointsSeen: undefined };
  }
  agg.room.status = "active";
  agg.room.completedAt = undefined;
  agg.room.updatedAt = new Date().toISOString();
  agg.debrief = undefined;
  // The next check-in asks afresh.
  for (const f of Object.values(agg.feedbackByParticipant ?? {})) {
    f.followUp = undefined;
    f.points = undefined;
  }
  for (const [id, keys] of Object.entries(agg.remindersSent ?? {})) agg.remindersSent![id] = keys.filter((k) => k !== "followup");
  saveRoomAggregate(agg);

  const locale = await getRequestLocale();
  after(() => runReopenTurn(agg.room.id, again.map((p) => p.text), locale));
  return NextResponse.json({ ok: true });
}
