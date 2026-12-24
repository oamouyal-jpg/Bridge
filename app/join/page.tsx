"use client";

import { ConsentLine } from "@/components/legal/LegalLinks";
import { AppTopBar } from "@/components/AppTopBar";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { WarmPageFrame } from "@/components/WarmPageFrame";
import { useBridgeLocale } from "@/components/i18n/BridgeLocaleProvider";
import Link from "next/link";
import { adoptSeat, fetchSeat, roomAuthHeaders, saveSession, type SeatInfo } from "@/lib/bridge-session";

export default function JoinRoomPage() {
  const router = useRouter();
  const { t } = useBridgeLocale();
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [room, setRoom] = useState<SeatInfo | null>(null);
  const nameRef = useRef<HTMLInputElement | null>(null);
  const codeRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const fromLink = params.get("code")?.trim();
    // Arriving from an invite link: the code is filled in, so go straight to the name.
    if (fromLink) {
      setCode(fromLink);
      nameRef.current?.focus();
    } else {
      codeRef.current?.focus();
    }
  }, []);

  // As soon as the code is complete: if this person is already in the room,
  // take them to their own side instead of offering them the empty seat.
  useEffect(() => {
    const trimmed = code.trim();
    setRoom(null);
    if (trimmed.length < 6) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const info = await fetchSeat(trimmed);
      if (cancelled || !info) return;
      if (adoptSeat(info)) router.replace(`/room/${info.roomId}`);
      else setRoom(info);
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [code, router]);

  const returnHref = `/signin?next=${encodeURIComponent(room ? `/room/${room.roomId}` : "/rooms")}`;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const trimmed = code.trim();
      const info = await fetchSeat(trimmed);
      if (info && adoptSeat(info)) {
        router.push(`/room/${info.roomId}`);
        return;
      }
      const res = await fetch(`/api/rooms/${encodeURIComponent(trimmed)}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(info ? roomAuthHeaders(info.roomId) : {}) },
        body: JSON.stringify({ displayName: name }),
      });
      const data = (await res.json()) as {
        error?: string;
        code?: string;
        room?: { id: string };
        participant?: { id: string; displayName: string };
        token?: string;
      };
      if (data.code === "NAME_TAKEN") throw new Error(t.account.nameTaken.replace("{name}", name.trim()));
      if (data.code === "ENDED") throw new Error(t.join.ended);
      if (!res.ok) throw new Error(data.error ?? "Could not join.");
      if (!data.room || !data.participant) throw new Error("Invalid response.");
      saveSession(data.room.id, {
        participantId: data.participant.id,
        displayName: data.participant.displayName,
        token: data.token,
      });
      router.push(`/room/${data.room.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <WarmPageFrame>
      <AppTopBar />
      <main className="px-4 py-10 sm:py-16">
        <div className="mx-auto max-w-lg">
          <Card className="shadow-bridge-lift">
            <CardHeader className="space-y-2 p-6 sm:p-8 sm:pb-6">
              <CardTitle className="text-2xl">{t.join.title}</CardTitle>
              <CardDescription>{t.join.description}</CardDescription>
            </CardHeader>
            <CardContent className="p-6 pt-0 sm:p-8 sm:pt-0">
              <form onSubmit={onSubmit} className="space-y-5">
                <label className="block text-sm font-medium text-bridge-ink">
                  {t.join.inviteCodeLabel}
                  <Input
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    ref={codeRef}
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    className="mt-2 font-mono tracking-wider"
                    placeholder={t.join.inviteCodePlaceholder}
                    disabled={loading}
                  />
                </label>
                <label className="block text-sm font-medium text-bridge-ink">
                  {t.join.displayNameLabel}
                  <Input
                    required
                    ref={nameRef}
                    autoComplete="given-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="mt-2"
                    disabled={loading}
                  />
                </label>
                {room && room.others.length > 0 && (
                  <p className="rounded-lg border border-bridge-mist bg-bridge-cream px-3 py-2 text-sm text-bridge-stone" role="status">
                    {t.account.joinAs.replace("{names}", room.others.join(", "))}
                  </p>
                )}
                {error && (
                  <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
                    {error}
                  </p>
                )}
                <Button type="submit" size="lg" disabled={loading} className="w-full">
                  {loading ? t.join.submitting : t.join.submit}
                </Button>
                <ConsentLine />
              </form>
              <div className="mt-6 border-t border-bridge-mist pt-5 text-sm leading-relaxed text-bridge-stone">
                <p>{t.account.alreadyIn}</p>
                <Button asChild variant="secondary" size="sm" className="mt-3">
                  <Link href={returnHref}>{t.account.returnButton}</Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </main>
    </WarmPageFrame>
  );
}
