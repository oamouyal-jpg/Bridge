"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Bell, BellOff, Loader2, LogOut, Plus } from "lucide-react";
import { AppTopBar } from "@/components/AppTopBar";
import { useBridgeLocale } from "@/components/i18n/BridgeLocaleProvider";
import { Button } from "@/components/ui/button";
import { WarmPageFrame } from "@/components/WarmPageFrame";
import { loadSession, saveSession } from "@/lib/bridge-session";
import type { RoomStatus } from "@/lib/types";

type MyRoom = {
  roomId: string;
  participantId: string;
  displayName: string;
  title: string;
  status: RoomStatus;
  updatedAt: string;
  others: string[];
};

export default function MyRoomsPage() {
  const { t } = useBridgeLocale();
  const a = t.account;
  const router = useRouter();
  const [email, setEmail] = useState<string | null>(null);
  const [rooms, setRooms] = useState<MyRoom[] | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [remindersOn, setRemindersOn] = useState<boolean | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/me/rooms", { cache: "no-store" });
    if (res.status === 401) {
      router.replace("/signin?next=/rooms");
      return;
    }
    const data = (await res.json()) as { email: string; rooms: MyRoom[] };
    setEmail(data.email);
    setRooms(data.rooms);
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
    if (loadSession(r.roomId)?.participantId !== r.participantId) {
      saveSession(r.roomId, { participantId: r.participantId, displayName: r.displayName });
    }
    router.push(`/room/${r.roomId}`);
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
    for (const r of mine) localStorage.removeItem(`bridge_v2_${r.roomId}`);
    window.location.replace("/");
  }

  async function signOut() {
    await fetch("/api/auth/logout", { method: "POST" });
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
              <Button type="button" variant="ghost" size="sm" onClick={() => void signOut()}>
                <LogOut className="h-4 w-4" aria-hidden />
                {a.signOut}
              </Button>
            </div>
          </div>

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

          {rooms !== null && (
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
