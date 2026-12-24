import { after, NextResponse } from "next/server";
import { runPointsTurn } from "@/lib/facilitator-service";
import { checkPointWording } from "@/lib/guide/agreement";
import { answerPoint, editPoint } from "@/lib/guide/points";
import { getRequestLocale } from "@/lib/i18n/server-locale";
import { isAiConfigured } from "@/lib/ai";
import { requireParticipant } from "@/lib/participant-auth";
import { rateLimited } from "@/lib/rate-limit";
import { getAggregate, resolveRoomIdFromCode } from "@/lib/room-service";
import { noteSafety, screenPrivateMessage } from "@/lib/safety-service";
import { saveRoomAggregate } from "@/lib/store";

const clean = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, 400) : "");

/** Accept, decline or change one point of the agreement. The answer is private to the person giving it. */
export async function POST(request: Request, context: { params: Promise<{ roomId: string }> }) {
  try {
    const { roomId: raw } = await context.params;
    const agg = getAggregate(resolveRoomIdFromCode(raw) ?? raw);
    if (!agg) return NextResponse.json({ error: "Room not found." }, { status: 404 });
    const auth = requireParticipant(request, agg);
    if (!auth.ok) return auth.response;
    const me = auth.participantId;
    const limited = rateLimited(`points:${me}`, 60, 10);
    if (limited) return limited;

    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const point = agg.agreementPoints?.find((p) => p.id === body.pointId);
    if (agg.room.status !== "active" || agg.participants.get(me)?.leftAt || !point || !point.voters.includes(me)) {
      return NextResponse.json({ error: "This point can't be answered now." }, { status: 400 });
    }
    // Nobody accepts wording they haven't seen.
    const stale = () => point.version !== body.version;
    const changedMeanwhile = () => NextResponse.json({ error: "This point was just changed.", code: "CHANGED" }, { status: 409 });
    if (stale()) return changedMeanwhile();

    const locale = await getRequestLocale();
    if (body.action === "accept" || body.action === "decline") {
      answerPoint(agg, point, me, body.action);
    } else if (body.action === "edit") {
      const text = clean(body.text);
      const ifSlips = clean(body.ifSlips);
      if (!text) return NextResponse.json({ error: "Write what the point should say." }, { status: 400 });
      if (isAiConfigured()) {
        const whole = `${text}\n${ifSlips}`;
        const [safety, wording] = await Promise.all([screenPrivateMessage(whole, locale), checkPointWording(whole)]);
        if (noteSafety(agg, me, safety) || agg.steeringStopped) saveRoomAggregate(agg);
        if (!safety.safeToMediate || wording.hostile) return NextResponse.json({ ok: false, problem: "hostile" });
        if (wording.vague && body.anyway !== true) return NextResponse.json({ ok: false, problem: "vague" });
        if (stale()) return changedMeanwhile();
      }
      editPoint(agg, point, me, text, ifSlips);
    } else {
      return NextResponse.json({ error: "Unknown action." }, { status: 400 });
    }
    saveRoomAggregate(agg);
    after(() => runPointsTurn(agg.room.id, locale));
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("[bridge] answering a point failed", e);
    return NextResponse.json({ error: "Could not save your answer." }, { status: 500 });
  }
}
