import type { AgreementPoint, ClientPoint } from "../types";
import type { RoomAggregate } from "../store";

/**
 * The agreement, point by point. A point is final only when everyone accepted
 * the same wording. Who said what stays on the server: people see "agreed" or
 * "still open", never a name.
 */

/** Signs that someone may be unsafe: Bridge no longer steers towards an agreement. */
export function steeringBlocked(agg: RoomAggregate): boolean {
  return Boolean(agg.steeringStopped) || Object.keys(agg.safetyByParticipant ?? {}).length > 0;
}

const everyoneAnswered = (p: AgreementPoint) => p.voters.every((id) => p.answers[id]);

export function pointStatus(agg: RoomAggregate, p: AgreementPoint): ClientPoint["status"] {
  if (p.finalAt) return "final";
  // While steering is blocked nothing new becomes final, and nobody is told why.
  if (steeringBlocked(agg) || !everyoneAnswered(p)) return "waiting";
  return "open";
}

/** Record an answer. The caller saves. */
export function answerPoint(agg: RoomAggregate, p: AgreementPoint, who: string, choice: "accept" | "decline") {
  const at = new Date().toISOString();
  p.answers[who] = { choice, at };
  const all = everyoneAnswered(p) && p.voters.every((id) => p.answers[id].choice === "accept");
  if (!all) p.finalAt = undefined;
  else if (!steeringBlocked(agg)) p.finalAt ??= at;
}

/** New wording: everyone answers again; the person who wrote it has said yes to it. */
export function editPoint(agg: RoomAggregate, p: AgreementPoint, who: string, text: string, ifSlips?: string) {
  p.text = text;
  p.ifSlips = ifSlips || undefined;
  p.version += 1;
  p.answers = {};
  p.finalAt = undefined;
  answerPoint(agg, p, who, "accept");
}

export function projectPoints(agg: RoomAggregate, viewer: string): ClientPoint[] {
  return (agg.agreementPoints ?? []).map((p) => ({
    id: p.id,
    text: p.text,
    ifSlips: p.ifSlips,
    version: p.version,
    status: pointStatus(agg, p),
    myAnswer: p.answers[viewer]?.choice,
    changed: p.version > 1 && !p.answers[viewer],
  }));
}

export const pointLine = (p: Pick<AgreementPoint, "text" | "ifSlips">) => (p.ifSlips ? `${p.text} (${p.ifSlips})` : p.text);
