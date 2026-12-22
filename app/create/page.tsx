"use client";

import { ConsentLine } from "@/components/legal/LegalLinks";
import { AppTopBar } from "@/components/AppTopBar";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { WarmPageFrame } from "@/components/WarmPageFrame";
import { useBridgeLocale } from "@/components/i18n/BridgeLocaleProvider";
import { saveSession } from "@/lib/bridge-session";
import {
  ROOM_PARTICIPANT_CAP_MAX,
  ROOM_PARTICIPANT_CAP_MIN,
  suggestedMaxParticipants,
} from "@/lib/room-capacity";
import type { RoomCategory } from "@/lib/types";

export default function CreateRoomPage() {
  const router = useRouter();
  const { t } = useBridgeLocale();
  const categories: { id: RoomCategory; label: string }[] = [
    { id: "relationship", label: t.create.categoryRelationship },
    { id: "family", label: t.create.categoryFamily },
    { id: "friendship", label: t.create.categoryFriendship },
    { id: "workplace", label: t.create.categoryWorkplace },
    { id: "other", label: t.create.categoryOther },
  ];
  const [title, setTitle] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState<RoomCategory>("relationship");
  const [maxParticipants, setMaxParticipants] = useState(2);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setMaxParticipants(suggestedMaxParticipants(category));
  }, [category]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title || "Bridge room",
          displayName: name,
          category,
          maxParticipants: category === "relationship" ? 2 : maxParticipants,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        room?: { id: string };
        participant?: { id: string; displayName: string };
        token?: string;
      };
      if (!res.ok) throw new Error(data.error ?? "Could not create room.");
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
              <CardTitle className="text-2xl">{t.create.title}</CardTitle>
              <CardDescription>{t.create.description}</CardDescription>
            </CardHeader>
            <CardContent className="p-6 pt-0 sm:p-8 sm:pt-0">
              <form onSubmit={onSubmit} className="space-y-5">
                <label className="block text-sm font-medium text-bridge-ink">
                  {t.create.roomTitleLabel}
                  <Input
                    autoFocus
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="mt-2"
                    placeholder={t.create.roomTitlePlaceholder}
                    disabled={loading}
                  />
                </label>
                <label className="block text-sm font-medium text-bridge-ink">
                  {t.create.displayNameLabel}
                  <Input
                    required
                    autoComplete="given-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="mt-2"
                    placeholder={t.create.displayNamePlaceholder}
                    disabled={loading}
                  />
                </label>
                <div>
                  <p className="text-sm font-medium text-bridge-ink">{t.create.contextLabel}</p>
                  <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3" role="radiogroup" aria-label={t.create.contextLabel}>
                    {categories.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        role="radio"
                        aria-checked={category === c.id}
                        onClick={() => setCategory(c.id)}
                        className={`rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bridge-sage ${
                          category === c.id
                            ? "border-bridge-sage bg-bridge-honey text-bridge-sage ring-1 ring-bridge-sage"
                            : "border-bridge-mist bg-white text-bridge-ink hover:bg-bridge-sand/60"
                        }`}
                      >
                        {c.label}
                      </button>
                    ))}
                  </div>
                </div>
                {category !== "relationship" && (
                  <label className="block text-sm font-medium text-bridge-ink">
                    {t.create.maxPeopleLabel}
                    <span className="mt-1 block text-xs font-normal text-bridge-stone">
                      {t.create.maxPeopleNote} ({ROOM_PARTICIPANT_CAP_MIN}–{ROOM_PARTICIPANT_CAP_MAX})
                    </span>
                    <select
                      className="mt-2 h-11 w-full rounded-lg border border-bridge-mist bg-white px-3 text-sm text-bridge-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bridge-sage/25"
                      value={maxParticipants}
                      onChange={(e) => setMaxParticipants(Number(e.target.value))}
                      disabled={loading}
                    >
                      {Array.from(
                        {
                          length: ROOM_PARTICIPANT_CAP_MAX - ROOM_PARTICIPANT_CAP_MIN + 1,
                        },
                        (_, i) => i + ROOM_PARTICIPANT_CAP_MIN
                      ).map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {error && (
                  <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
                    {error}
                  </p>
                )}
                <Button type="submit" size="lg" disabled={loading} className="w-full">
                  {loading ? t.create.submitting : t.create.submit}
                </Button>
                <ConsentLine />
              </form>
            </CardContent>
          </Card>
        </div>
      </main>
    </WarmPageFrame>
  );
}
