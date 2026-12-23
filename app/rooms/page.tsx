"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Bell, BellOff, Loader2, LogOut, Plus } from "lucide-react";
import { AppTopBar } from "@/components/AppTopBar";
import { useBridgeLocale } from "@/components/i18n/BridgeLocaleProvider";
import { Button } from "@/components/ui/button";
import { WarmPageFrame } from "@/components/WarmPageFrame";
import { adoptSeat, clearSession, deviceRoomIds, fetchSeat, roomFetch } from "@/lib/bridge-session";
import type { RoomStatus } from "@/lib/types";

type MyRoom = {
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

export default function MyRoomsPage() {
  const { t } = useBridgeLocale();
  const a = t.account;
  const router = useRouter();
  const [email, setEmail] = useState<string | null>(null);
  const [rooms, setRooms] = useState<MyRoom[] | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [signedOut, setSignedOut] = useState(false);
  const [remindersOn, setRemindersOn] = useState<boolean | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/me/rooms", { cache: "no-store" });
    const out = res.status === 401;
    const ids = deviceRoomIds();
    if (out && ids.length === 0) {
      router.replace("/signin?next=/rooms");
      return;
    }
    const data = out ? { email: null, rooms: [] } : ((await res.json()) as { email: string; rooms: MyRoom[] });
    // Rooms this device can open that aren't saved to the email yet.
    const known = new Set(data.rooms.map((r) => r.roomId));
    const local = await Promise.all(ids.filter((id) => !known.has(id)).map((id) => fetchSeat(id)));
    const deviceRooms = local.flatMap((i): MyRoom[] =>
      i?.seat && i.status
        ? [{ roomId: i.roomId, ...i.seat, title: i.title ?? "", status: i.status, updatedAt: i.updatedAt ?? "", others: i.others, deviceOnly: true }]
        : []
    );
    setSignedOut(out);
    setEmail(data.email);
    setRooms([...data.rooms, ...deviceRooms].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
    if (out) return;
    const rem = (await (await fetch("/api/me/reminders", { cache: "no-store" })).json()) as { on?: boolean };
    setRemindersOn(rem.on ?? null);
  }, [router]);

  useEffect(() => {
    void load();
  }, [load]);

  const statusLabel: Record<RoomStatus, string> = {
    waiting_for_second_participant: a.waitingForOthers,
    intake_in_progress: t.room.steps.private,
    ready_for_mediation: t.room.header.statusReady,
    active: t.room.header.statusActive,
    paused: t.room.header.statusPaused,
    completed: t.room.header.statusCompleted,
  };

  function open(r: MyRoom) {
    // This device may never have been in the room: remember which seat is ours.
    // The sign-in cookie proves it to the server, so no device token is needed.
    adoptSeat({ roomId: r.roomId, seat: { participantId: r.participantId, displayName: r.displayName }, others: r.others });
    router.push(`/room/${r.roomId}`);
  }

  /** Deliberate, never automatic here: on a shared computer the room may be someone else's. */
  async function saveToEmail(r: MyRoom) {
    const res = await roomFetch(r.roomId, `/api/rooms/${encodeURIComponent(r.roomId)}/link`, { method: "POST" }).catch(() => undefined);
    if (res?.ok) await load();
    else alert(t.panels.error);
  }

  function forget(r: MyRoom) {
    if (!window.confirm(a.forgetConfirm)) return;
    clearSession(r.roomId);
    setRooms((list) => list?.filter((x) => x.roomId !== r.roomId) ?? null);
  }

  async function toggleReminders() {
    const next = !remindersOn;
    setRemindersOn(next);
    const res = await fetch("/api/me/reminders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ on: next }),
    }).catch(() => undefined);
    if (!res?.ok) setRemindersOn(!next);
  }

  async function deleteAccount() {
    const mine = rooms ?? [];
    const res = await fetch("/api/me/account", { method: "DELETE" }).catch(() => undefined);
    if (!res?.ok) {
      alert(t.panels.error);
      return;
    }
    // Forget the rooms on this device too.
    for (const r of mine) clearSession(r.roomId);
    window.location.replace("/");
  }

  async function signOut() {
    await fetch("/api/auth/logout", { method: "POST" });
    // Saved to the email, so nothing is lost; the next person on this device can't open them.
    for (const r of rooms ?? []) if (!r.deviceOnly) clearSession(r.roomId);
    router.replace("/");
  }

  return (
    <WarmPageFrame>
      <AppTopBar />
      <main className="px-4 py-10 sm:py-14">
        <div className="mx-auto max-w-2xl space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-bridge-ink">{a.roomsTitle}</h1>
              {email && <p className="mt-1 text-sm text-bridge-stone">{a.roomsSignedInAs.replace("{email}", email)}</p>}
            </div>
            <div className="flex gap-2">
              <Button asChild variant="brand" size="sm">
                <Link href="/create">
                  <Plus className="h-4 w-4" aria-hidden />
                  {a.startNew}
                </Link>
              </Button>
              {email && (
                <Button type="button" variant="ghost" size="sm" onClick={() => void signOut()}>
                  <LogOut className="h-4 w-4" aria-hidden />
                  {a.signOut}
                </Button>
              )}
            </div>
          </div>

          {signedOut && (
            <div className="space-y-3 rounded-xl border border-bridge-sage/30 bg-white p-4 text-sm leading-relaxed text-bridge-stone">
              <p>{a.deviceNote}</p>
              <Button asChild size="sm">
                <Link href="/signin?next=/rooms">{a.saveRoomButton}</Link>
              </Button>
            </div>
          )}

          {rooms === null ? (
            <p className="flex items-center gap-2 text-sm text-bridge-stone">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              {t.room.loading}
            </p>
          ) : rooms.length === 0 ? (
            <p className="rounded-xl border border-dashed border-bridge-mist bg-white p-6 text-sm text-bridge-stone">{a.roomsEmpty}</p>
          ) : (
            <ul className="space-y-3">
              {rooms.map((r) => (
                <li key={r.participantId}>
                  <button
                    type="button"
                    onClick={() => open(r)}
                    className="flex w-full items-center justify-between gap-4 rounded-xl border border-bridge-mist bg-white p-4 text-start shadow-bridge transition-colors hover:border-bridge-sage/50"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-semibold text-bridge-ink">{r.title}</span>
                      <span className="mt-0.5 block truncate text-sm text-bridge-stone">
                        {r.others.length ? a.withNames.replace("{names}", r.others.join(", ")) : a.waitingForOthers}
                        {" · "}
                        {statusLabel[r.status]}
                      </span>
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-bridge-sage">
                      {a.open}
                      <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden />
                    </span>
                  </button>
                  {r.deviceOnly && (
                    <div className="mt-1 flex flex-wrap gap-x-4 px-4 text-xs">
                      {email && (
                        <button type="button" onClick={() => void saveToEmail(r)} className="font-medium text-bridge-sage underline">
                          {a.saveRoomButton}
                        </button>
                      )}
                      <button type="button" onClick={() => forget(r)} className="text-bridge-stone underline hover:text-bridge-ink">
                        {a.forget}
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}

          {remindersOn !== null && (
            <section className="flex items-start justify-between gap-4 rounded-xl border border-bridge-mist bg-white p-4">
              <div className="flex gap-3">
                {remindersOn ? (
                  <Bell className="mt-0.5 h-5 w-5 shrink-0 text-bridge-sage" aria-hidden />
                ) : (
                  <BellOff className="mt-0.5 h-5 w-5 shrink-0 text-bridge-stone" aria-hidden />
                )}
                <div>
                  <h2 className="text-sm font-semibold text-bridge-ink">{t.reminders.settingLabel}</h2>
                  <p className="mt-0.5 text-sm leading-relaxed text-bridge-stone">
                    {remindersOn ? t.reminders.settingOn : t.reminders.settingOff}
                  </p>
                </div>
              </div>
              <Button type="button" size="sm" variant="secondary" className="shrink-0" onClick={() => void toggleReminders()}>
                {remindersOn ? t.reminders.turnOff : t.reminders.turnOn}
              </Button>
            </section>
          )}

          {rooms !== null && email && (
            <section className="px-4 text-sm text-bridge-stone">
              {confirmDelete ? (
                <div className="space-y-3 rounded-xl border border-red-200 bg-white p-4">
                  <h2 className="font-semibold text-bridge-ink">{t.legal.deleteTitle}</h2>
                  <p className="leading-relaxed">{t.legal.deleteBody}</p>
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" size="sm" variant="destructive" onClick={() => void deleteAccount()}>
                      {t.legal.deleteConfirm}
                    </Button>
                    <Button type="button" size="sm" variant="secondary" onClick={() => setConfirmDelete(false)}>
                      {t.legal.cancel}
                    </Button>
                  </div>
                </div>
              ) : (
                <button type="button" className="underline hover:text-bridge-ink" onClick={() => setConfirmDelete(true)}>
                  {t.legal.deleteButton}
                </button>
              )}
            </section>
          )}
        </div>
      </main>
    </WarmPageFrame>
  );
}
