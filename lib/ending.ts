import { presentIds, writerIds, MIN_READY } from "./readiness";
import { getMessages } from "./i18n";
import type { SessionDebrief } from "./types";
import type { Locale } from "./i18n/types";
import { getOrCreateAggregate, saveRoomAggregate, type RoomAggregate } from "./store";
import { pointLine, pointStatus, steeringBlocked } from "./guide/points";
import { generateSessionDebrief } from "./summary-service";

/** Everyone still in the room has agreed to finish. */
export function everyoneAgreed(agg: RoomAggregate): boolean {
  const req = agg.room.endRequest;
  if (!req || req.declinedBy) return false;
  const here = presentIds(agg);
  return here.length > 0 && here.every((id) => req.agreed.includes(id));
}

/** Only points everyone accepted count as agreed, whatever the AI made of the conversation. */
function withPoints(agg: RoomAggregate, debrief: SessionDebrief): SessionDebrief {
  const points = agg.agreementPoints ?? [];
  const open = points.filter((p) => !p.finalAt).map((p) => p.text);
  return {
    ...debrief,
    agreed: points.filter((p) => p.finalAt).map(pointLine),
    stillOpen: [...open, ...(debrief.stillOpen ?? [])].slice(0, 6),
    professional: agg.guide?.professional,
  };
}

/**
 * Someone may be unsafe. Nothing written here may nudge them towards what the
 * other person wants, so the AI doesn't write it, and nobody is told why.
 */
function quietEnding(agg: RoomAggregate, locale: Locale = "en"): SessionDebrief {
  return {
    whatEachSideNeeds: [],
    coreStruggle: "",
    misunderstandings: [],
    bestNextStep: getMessages(locale).guide.sayPause,
    agreed: (agg.agreementPoints ?? []).filter((p) => p.finalAt).map(pointLine),
    stillOpen: [],
  };
}

const finishing = new Map<string, Promise<void>>();

/** Close the conversation and write the summary, once, when everyone has agreed. */
export function finishIfAgreed(roomId: string, locale?: Locale): Promise<void> {
  const running = finishing.get(roomId);
  if (running) return running;
  const task = finish(roomId, locale).finally(() => finishing.delete(roomId));
  finishing.set(roomId, task);
  return task;
}

async function finish(roomId: string, locale?: Locale): Promise<void> {
  const agg = getOrCreateAggregate(roomId);
  if (!agg || agg.room.status === "completed" || !everyoneAgreed(agg)) return;

  const writers = writerIds(agg);
  const debrief =
    writers.length < MIN_READY
      ? { whatEachSideNeeds: [], coreStruggle: "", misunderstandings: [], bestNextStep: "", oneSided: true }
      : steeringBlocked(agg)
        ? quietEnding(agg, locale)
        : withPoints(agg, await generateSessionDebrief({
          shared: agg.sharedMessages,
          names: Object.fromEntries(writers.map((id) => [id, agg.participants.get(id)?.displayName ?? "Someone"])),
          locale,
          points: (agg.agreementPoints ?? []).map((p) => ({ text: p.text, agreed: pointStatus(agg, p) === "final" })),
        }));

  const latest = getOrCreateAggregate(roomId);
  // Someone may have changed their mind while the summary was being written.
  if (!latest || latest.room.status === "completed" || !everyoneAgreed(latest)) return;
  latest.debrief = debrief;
  latest.room.completedAt ??= new Date().toISOString();
  latest.room.status = "completed";
  latest.room.updatedAt = new Date().toISOString();
  latest.room.endRequest = undefined;
  saveRoomAggregate(latest);
}
