import { isAuthorizedParticipant } from "@/lib/participant-auth";
import { NextResponse } from "next/server";
import { sharedThreadText } from "@/lib/shared-context";
import { generateAdvancedInsightReport } from "@/lib/advanced-insight-report-service";
import { isFreeMode } from "@/lib/free-mode";
import { getRequestLocale } from "@/lib/i18n/server-locale";
import { getAggregate, resolveRoomIdFromCode } from "@/lib/room-service";
import { MIN_READY, writerIds } from "@/lib/readiness";
import { saveRoomAggregate } from "@/lib/store";

export async function POST(
  request: Request,
  context: { params: Promise<{ roomId: string }> }
) {
  try {
    const { roomId: raw } = await context.params;
    const id = resolveRoomIdFromCode(raw) ?? raw;
    const agg = getAggregate(id);
    if (!agg) return NextResponse.json({ error: "Room not found." }, { status: 404 });

    const body = (await request.json()) as { participantId?: string };
    const participantId = body.participantId ?? "";
    if (!isAuthorizedParticipant(request, agg, participantId)) {
      return NextResponse.json({ error: "Invalid participant." }, { status: 403 });
    }

    if (writerIds(agg).length < MIN_READY) {
      return NextResponse.json({ error: "At least two people need to have written first.", code: "NEED_TWO_WRITERS" }, { status: 400 });
    }

    const freeMode = isFreeMode();
    if (!freeMode && (agg.credits?.insightReport ?? 0) < 1) {
      return NextResponse.json(
        { error: "Insight report requires purchase.", code: "PAYWALL", feature: "insight" },
        { status: 402 }
      );
    }

    const locale = await getRequestLocale();
    const report = await generateAdvancedInsightReport({
      sharedThread: sharedThreadText(agg),
      participantCount: agg.participants.size,
      locale,
    });

    if (!freeMode) {
      agg.credits!.insightReport -= 1;
    }
    agg.latestInsightReport = report;
    saveRoomAggregate(agg);

    return NextResponse.json({ report });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Failed.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
