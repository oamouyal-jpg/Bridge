import { accountFromOptOutToken, allSavedSeats, findAccount, reminderOptOutToken } from "./accounts";
import { sendEmail, simpleEmailHtml } from "./email";
import { isFollowUpDue } from "./follow-up";
import { getMessages, isLocale, isRtlLocale } from "./i18n";
import { isReady, presentIds, syncAndSave } from "./readiness";
import { getOrCreateAggregate, saveRoomAggregate, type RoomAggregate } from "./store";

/**
 * Email reminders, so a guided conversation doesn't stall because someone
 * closed the tab. Only for seats saved to an email account with reminders on.
 *
 *   turn      Bridge asked you a question, you haven't answered for
 *             BRIDGE_TURN_NUDGE_MINUTES (default 10) and you aren't in the
 *             room. Once per question; at most one every 6 hours per room.
 *   ready     Everyone finished their private chat; you aren't in the room.
 *   followup  The "how are things now?" check-in is open and unanswered.
 *
 * Emails never contain anything anyone wrote — just the room name and a link.
 * A sweep runs every minute inside the server (instrumentation.ts) and can
 * also be triggered by an external scheduler via POST /api/reminders/run.
 */

const minutes = (env: string | undefined, fallback: number) => {
  const n = Number(env);
  return (Number.isFinite(n) && n >= 0 ? n : fallback) * 60_000;
};
const TURN_AFTER = () => minutes(process.env.BRIDGE_TURN_NUDGE_MINUTES, 10);
const AWAY_FOR = () => minutes(process.env.BRIDGE_AWAY_MINUTES, 5);
const TURN_GAP = 6 * 60 * 60_000;

// ---------- Presence (in memory: who has had the room open recently) ----------

type Presence = { seen: Map<string, number>; origin?: string };
const PKEY = "__bridge_presence_v1__";
function presence(): Presence {
  const g = globalThis as unknown as Record<string, Presence | undefined>;
  g[PKEY] ??= { seen: new Map() };
  return g[PKEY]!;
}

/** Called whenever a participant loads their room (the page polls every few seconds). */
export function markSeen(roomId: string, participantId: string, origin?: string) {
  const p = presence();
  p.seen.set(`${roomId}:${participantId}`, Date.now());
  if (origin && !p.origin) p.origin = origin;
}

function isAway(roomId: string, participantId: string, now: number) {
  const last = presence().seen.get(`${roomId}:${participantId}`) ?? 0;
  return now - last >= AWAY_FOR();
}

function publicUrl(): string {
  return (process.env.BRIDGE_PUBLIC_URL?.trim() || presence().origin || "http://localhost:3000").replace(/\/$/, "");
}

// ---------- What is due ----------

export type ReminderKind = "turn" | "ready" | "followup";

function dueReminder(agg: RoomAggregate, participantId: string, now: number): { kind: ReminderKind; key: string } | undefined {
  const sent = new Set(agg.remindersSent?.[participantId] ?? []);
  const status = agg.room.status;
  if (agg.participants.get(participantId)?.leftAt) return undefined;

  if (status === "completed") {
    if (isFollowUpDue(agg.room, now) && !agg.feedbackByParticipant?.[participantId]?.followUp && !sent.has("followup")) {
      return { kind: "followup", key: "followup" };
    }
    return undefined;
  }

  if (!isAway(agg.room.id, participantId, now)) return undefined;

  // Someone still in their own private chat has nothing to answer in the shared one yet.
  if (!isReady(agg, participantId)) return undefined;
  const everyoneReady = presentIds(agg).every((id) => isReady(agg, id));
  if (((status === "ready_for_mediation" && everyoneReady) || status === "active") && agg.sharedMessages.length === 0 && !sent.has("ready")) {
    // Don't double up with a turn reminder for the opening question.
    const opening = agg.facilitatorTurns?.[0];
    if (!(opening && sent.has(`turn:${opening.id}`))) return { kind: "ready", key: "ready" };
  }

  if (status === "active") {
    const turn = agg.facilitatorTurns?.at(-1);
    if (!turn) return undefined;
    // Nothing to answer: Bridge only said that they can finish or pause.
    if (turn.move === "wrap" || turn.move === "pause" || turn.move === "hold") return undefined;
    const askedMe = !turn.addressedTo || turn.addressedTo === participantId;
    const answered = turn.move === "draft" ? (agg.agreementPoints ?? []).every((p) => p.answers[participantId]) : agg.sharedMessages.some((m) => m.sourceParticipantId === participantId && m.createdAt > turn.createdAt);
    const key = `turn:${turn.id}`;
    if (!askedMe || answered || sent.has(key)) return undefined;
    if (now - new Date(turn.createdAt).getTime() < TURN_AFTER()) return undefined;
    const lastTurnEmail = agg.remindersSent?.[`${participantId}:lastTurnAt`]?.[0];
    if (lastTurnEmail && now - Number(lastTurnEmail) < TURN_GAP) return undefined;
    // "ready" already covered an unanswered opening question.
    if (sent.has("ready") && agg.sharedMessages.length === 0) return undefined;
    return { kind: "turn", key };
  }
  return undefined;
}

function compose(kind: ReminderKind, roomTitle: string, roomId: string, accountId: string, localeRaw?: string) {
  const locale = isLocale(localeRaw) ? localeRaw : "en";
  const r = getMessages(locale).reminders;
  const [subject, heading, body] =
    kind === "turn"
      ? [r.turnSubject, r.turnHeading, r.turnBody]
      : kind === "ready"
        ? [r.readySubject, r.readyHeading, r.readyBody]
        : [r.followUpSubject, r.followUpHeading, r.followUpBody];
  const text = body.replace("{room}", roomTitle);
  const url = `${publicUrl()}/room/${encodeURIComponent(roomId)}`;
  const optOut = `${publicUrl()}/reminders/off?token=${encodeURIComponent(reminderOptOutToken(accountId))}`;
  return {
    subject,
    text: `${heading}\n\n${text}\n\n${url}\n\n${r.footer}\n${r.turnOffLink}: ${optOut}`,
    html: simpleEmailHtml({
      heading,
      body: text,
      button: r.openButton,
      url,
      footer: r.footer,
      footerLink: { label: r.turnOffLink, url: optOut },
      dir: isRtlLocale(locale) ? "rtl" : "ltr",
    }),
    optOut,
  };
}

let sweeping = false;

/** Check every saved seat and email whatever is due. Returns what was sent. */
export async function runReminderSweep(now = Date.now()): Promise<{ sent: { roomId: string; kind: ReminderKind }[] }> {
  if (sweeping) return { sent: [] };
  sweeping = true;
  const sent: { roomId: string; kind: ReminderKind }[] = [];
  try {
    for (const seat of allSavedSeats()) {
      const account = findAccount(seat.accountId);
      if (!account || account.remindersOff) continue;
      const agg = getOrCreateAggregate(seat.roomId);
      const me = agg?.participants.get(seat.participantId);
      if (!agg || !me || me.accountId !== account.id) continue;
      syncAndSave(agg);
      const due = dueReminder(agg, seat.participantId, now);
      if (!due) continue;

      // Record first, so a slow or failed send can never turn into repeated emails.
      agg.remindersSent ??= {};
      agg.remindersSent[seat.participantId] = [...(agg.remindersSent[seat.participantId] ?? []), due.key];
      if (due.kind === "turn") agg.remindersSent[`${seat.participantId}:lastTurnAt`] = [String(now)];
      saveRoomAggregate(agg);

      const mail = compose(due.kind, agg.room.title, agg.room.id, account.id, account.locale);
      try {
        await sendEmail({
          to: account.email,
          subject: mail.subject,
          text: mail.text,
          html: mail.html,
          headers: { "List-Unsubscribe": `<${mail.optOut}>` },
        });
        sent.push({ roomId: agg.room.id, kind: due.kind });
      } catch (err) {
        console.error("[bridge] reminder email failed", err);
      }
    }
  } finally {
    sweeping = false;
  }
  return { sent };
}

export { accountFromOptOutToken };
