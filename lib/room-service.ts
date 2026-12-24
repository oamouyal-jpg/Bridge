import { issueParticipantToken } from "./participant-auth";
import { nanoid } from "nanoid";
import { defaultEntitlements, migrateMonetizationFields } from "@/lib/entitlements";
import { syncAndSave, syncRoomStatus } from "@/lib/readiness";
import { clampMaxParticipants } from "@/lib/room-capacity";
import type { Room, RoomCategory, RoomStatus, Participant, TranslationMode } from "./types";
import {
  getOrCreateAggregate,
  hasInviteCode,
  registerNewRoom,
  resolveRoomIdFromInviteCode,
  saveRoomAggregate,
  type RoomAggregate,
} from "./store";

const CODE_ALPHABET = "23456789abcdefghjkmnpqrstuvwxyz";

function nowIso() {
  return new Date().toISOString();
}

function uniqueInviteCode(): string {
  let code = "";
  for (let g = 0; g < 30; g++) {
    code = "";
    for (let i = 0; i < 6; i++) {
      code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
    }
    if (!hasInviteCode(code)) return code;
  }
  return nanoid(6).toLowerCase();
}

export function resolveRoomIdFromCode(code: string): string | null {
  return resolveRoomIdFromInviteCode(code) ?? null;
}

export function createRoom(input: {
  title: string;
  displayName: string;
  category: RoomCategory;
  maxParticipants?: unknown;
}): { room: Room; participant: Participant; aggregate: RoomAggregate; token: string } {
  const roomId = nanoid(12);
  const inviteCode = uniqueInviteCode();
  const ts = nowIso();
  const participantId = `p_${nanoid(10)}`;
  const maxParticipants = clampMaxParticipants(input.maxParticipants, input.category);

  const room: Room = {
    id: roomId,
    title: input.title.trim() || "Untitled room",
    inviteCode,
    category: input.category,
    status: "intake_in_progress",
    participantIds: [participantId],
    maxParticipants,
    createdAt: ts,
    updatedAt: ts,
    isBusiness: input.category === "workplace",
    entitlements: defaultEntitlements(),
  };

  const participant: Participant = {
    id: participantId,
    roomId,
    displayName: input.displayName.trim(),
    joinedAt: ts,
    translationMode: "softened",
    intakeCompleted: false,
  };

  const aggregate = registerNewRoom(room);
  aggregate.participants.set(participantId, participant);
  const token = issueParticipantToken(aggregate, participantId);
  saveRoomAggregate(aggregate);

  console.log(
    `[bridge] room created id=${roomId} inviteCode=${inviteCode} category=${input.category}`
  );

  return { room, participant, aggregate, token };
}

/** Joining would reopen a conversation that people agreed to finish. */
export class RoomEndedError extends Error {
  constructor() {
    super("This conversation has already ended.");
  }
}

export function joinRoom(input: {
  inviteCode: string;
  displayName: string;
}): { room: Room; participant: Participant; aggregate: RoomAggregate; token: string } {
  /**
   * Users share whatever URL is in front of them, which is almost always the
   * /room/<roomId> URL from the host's address bar. So accept either form
   * (lowercased invite code OR case-sensitive room id) and resolve to a
   * valid room. We try invite-code first because that's the intended
   * identifier and it's cheaper (indexed lookup).
   */
  const raw = input.inviteCode.trim();
  const lowered = raw.toLowerCase();

  let roomId = resolveRoomIdFromCode(lowered);
  let aggregate = roomId ? getOrCreateAggregate(roomId) : undefined;

  if (!aggregate) {
    // Try the input as a direct room id.
    const maybe = getOrCreateAggregate(raw);
    if (maybe) {
      roomId = maybe.room.id;
      aggregate = maybe;
    }
  }

  if (!roomId || !aggregate) {
    console.warn(
      `[bridge] join failed: input="${raw}" matched neither invite code nor room id`
    );
    throw new Error("Room not found.");
  }

  if (aggregate.room.status === "completed") throw new RoomEndedError();
  const cap = aggregate.room.maxParticipants ?? 2;
  if (aggregate.participants.size >= cap) {
    throw new Error(`This room is full (${cap} participants).`);
  }

  const ts = nowIso();
  const participantId = `p_${nanoid(10)}`;
  const participant: Participant = {
    id: participantId,
    roomId,
    displayName: input.displayName.trim(),
    joinedAt: ts,
    translationMode: "softened",
    intakeCompleted: false,
  };

  aggregate.participants.set(participantId, participant);
  aggregate.room.participantIds = [...aggregate.room.participantIds, participantId];
  // A conversation that is already running carries on; the newcomer does their private chat first.
  syncRoomStatus(aggregate);
  aggregate.room.updatedAt = ts;
  const token = issueParticipantToken(aggregate, participantId);
  saveRoomAggregate(aggregate);

  return { room: aggregate.room, participant, aggregate, token };
}

export function getAggregate(roomId: string): RoomAggregate | undefined {
  const agg = getOrCreateAggregate(roomId);
  if (agg) {
    migrateMonetizationFields(agg);
    syncAndSave(agg);
  }
  return agg;
}

export function bumpRoomStatus(aggregate: RoomAggregate, status: RoomStatus): void {
  aggregate.room.status = status;
  aggregate.room.updatedAt = nowIso();
  saveRoomAggregate(aggregate);
}

export function setParticipantTranslationMode(
  aggregate: RoomAggregate,
  participantId: string,
  mode: TranslationMode
): void {
  const p = aggregate.participants.get(participantId);
  if (!p) throw new Error("Participant not found.");
  p.translationMode = mode;
  aggregate.participants.set(participantId, p);
  saveRoomAggregate(aggregate);
}
