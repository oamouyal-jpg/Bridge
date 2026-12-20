import { NextResponse } from "next/server";
import { accountRooms, currentAccount } from "@/lib/accounts";
import { getOrCreateAggregate } from "@/lib/store";

/** The signed-in person's rooms, newest activity first. */
export async function GET(request: Request) {
  const account = currentAccount(request);
  if (!account) return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  const rooms = accountRooms(account.id)
    .map(({ roomId, participantId }) => {
      const agg = getOrCreateAggregate(roomId);
      const me = agg?.participants.get(participantId);
      // Only rooms where this participant is still linked to this account.
      if (!agg || !me || me.accountId !== account.id) return undefined;
      return {
        roomId,
        participantId,
        displayName: me.displayName,
        title: agg.room.title,
        status: agg.room.status,
        category: agg.room.category,
        updatedAt: agg.room.updatedAt,
        others: [...agg.participants.values()].filter((p) => p.id !== participantId).map((p) => p.displayName),
      };
    })
    .filter((r): r is NonNullable<typeof r> => Boolean(r))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return NextResponse.json({ email: account.email, rooms });
}
