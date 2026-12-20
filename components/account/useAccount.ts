"use client";

import { useCallback, useEffect, useState } from "react";

/** Who is signed in on this device (null = nobody, undefined = still checking). */
export function useAccount() {
  const [email, setEmail] = useState<string | null | undefined>(undefined);
  const reload = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      const data = (await res.json()) as { account: { email: string } | null };
      setEmail(data.account?.email ?? null);
    } catch {
      setEmail(null);
    }
  }, []);
  useEffect(() => {
    void reload();
  }, [reload]);
  return { email, reload };
}
