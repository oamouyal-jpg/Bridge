"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { useBridgeLocale } from "@/components/i18n/BridgeLocaleProvider";
import { Button } from "@/components/ui/button";
import { adoptSeat, deviceRoomIds, fetchSeat } from "@/lib/bridge-session";
import type { RoomStatus } from "@/lib/types";

export type MyRoom = {
  roomId: string;
  participantId: string;
  displayName: string;
  title: string;
  status: RoomStatus;
  updatedAt: string;
  others: string[];
  /** Only saved on this device, not to an email. */
  deviceOnly?: boolean;
};

/** Every room this person can open: saved to their email, or saved on this device. Newest first. */
export async function loadMyRooms(): Promise<{ email: string | null; rooms: MyRoom[] }> {
  const res = await fetch("/api/me/rooms", { cache: "no-store" });
  const mine = res.ok ? ((await res.json()) as { email: string; rooms: MyRoom[] }) : { email: null, rooms: [] };
  const known = new Set(mine.rooms.map((r) => r.roomId));
  const local = await Promise.all(deviceRoomIds().filter((id) => !known.has(id)).map((id) => fetchSeat(id)));
  const device = local.flatMap((i): MyRoom[] =>
    i?.seat && i.status
      ? [{ roomId: i.roomId, ...i.seat, title: i.title ?? "", status: i.status, updatedAt: i.updatedAt ?? "", others: i.others, deviceOnly: true }]
      : []
  );
  return { email: mine.email, rooms: [...mine.rooms, ...device].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)) };
}

export function useOpenRoom() {
  const router = useRouter();
  return (r: MyRoom) => {
    // This device may never have been in the room: remember which seat is ours.
    // The sign-in cookie proves it to the server, so no device token is needed.
    adoptSeat({ roomId: r.roomId, seat: { participantId: r.participantId, displayName: r.displayName }, others: r.others });
    router.push(`/room/${r.roomId}`);
  };
}

/** One tappable room. `lead` is the big "continue" version. */
export function RoomCard({ room: r, lead }: { room: MyRoom; lead?: boolean }) {
  const { t } = useBridgeLocale();
  const a = t.account;
  const open = useOpenRoom();
  const statusLabel: Record<RoomStatus, string> = {
    waiting_for_second_participant: a.waitingForOthers,
    intake_in_progress: t.room.steps.private,
    ready_for_mediation: t.room.header.statusReady,
    active: t.room.header.statusActive,
    paused: t.room.header.statusPaused,
    completed: t.room.header.statusCompleted,
  };
  const details = [
    r.others.length ? a.withNames.replace("{names}", r.others.join(", ")) : a.waitingForOthers,
    statusLabel[r.status],
  ];
  return (
    <button
      type="button"
      onClick={() => open(r)}
      className={
        lead
          ? "block w-full rounded-2xl border-2 border-bridge-sage bg-white p-5 text-start shadow-bridge-lift"
          : "flex w-full items-center justify-between gap-4 rounded-xl border border-bridge-mist bg-white p-4 text-start shadow-bridge transition-colors hover:border-bridge-sage/50"
      }
    >
      <span className="block min-w-0">
        <span className={lead ? "block truncate text-xl font-semibold text-bridge-ink" : "block truncate font-semibold text-bridge-ink"}>{r.title}</span>
        <span className="mt-0.5 block truncate text-sm text-bridge-stone">{[...new Set(details)].join(" · ")}</span>
      </span>
      <span
        className={
          lead
            ? "mt-4 flex items-center justify-center gap-2 rounded-xl bg-bridge-sage px-4 py-3 font-semibold text-white"
            : "inline-flex shrink-0 items-center gap-1 text-sm font-medium text-bridge-sage"
        }
      >
        {lead ? a.continueCta : a.open}
        <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden />
      </span>
    </button>
  );
}

/** Top of the home page for anyone who already has a conversation. */
export function HomeRooms() {
  const { t } = useBridgeLocale();
  const [rooms, setRooms] = useState<MyRoom[]>([]);
  useEffect(() => {
    loadMyRooms().then((r) => setRooms(r.rooms)).catch(() => undefined);
  }, []);
  if (rooms.length === 0) return null;
  return (
    <section className="px-4 pt-8 sm:px-6" aria-labelledby="home-rooms">
      <div className="mx-auto max-w-xl space-y-3">
        <h2 id="home-rooms" className="text-2xl font-semibold tracking-tight text-bridge-ink">{t.account.roomsTitle}</h2>
        {rooms.slice(0, 3).map((r, i) => (
          <RoomCard key={r.participantId} room={r} lead={i === 0} />
        ))}
        {rooms.length > 3 && (
          <Button asChild variant="ghost" className="w-full">
            <Link href="/rooms">{t.account.myRooms} ({rooms.length})</Link>
          </Button>
        )}
      </div>
    </section>
  );
}
