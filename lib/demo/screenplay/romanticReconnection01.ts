import type { BridgeMessages } from "@/lib/i18n/schema";
import type { ScreenplayManifest } from "./types";

export const ROMANTIC_RECONNECTION_ID = "romantic_reconnection_01";

/** The example people see first: from hurt to a small agreement, in the viewer's language. */
export function romanticReconnection(t: BridgeMessages): ScreenplayManifest {
  const f = t.demo.film;
  return {
    id: ROMANTIC_RECONNECTION_ID,
    title: f.title,
    category: "romantic",
    durationSeconds: 62,
    autoplay: true,
    steps: [
      { type: "screenTitle", id: "title_1", durationMs: 2600, title: f.open1, subtitle: f.open2 },
      { type: "privateSessionStart", id: "private_a_start", durationMs: 800, participant: "him" },
      { type: "userMessage", id: "private_a_msg", durationMs: 4200, participant: "him", message: f.him1 },
      { type: "aiMessage", id: "private_a_ai", durationMs: 5200, participant: "bridge", message: f.himAi },
      { type: "privateSessionStart", id: "private_b_start", durationMs: 800, participant: "her" },
      { type: "userMessage", id: "private_b_msg", durationMs: 4200, participant: "her", message: f.her1 },
      { type: "aiMessage", id: "private_b_ai", durationMs: 5000, participant: "bridge", message: f.herAi },
      { type: "inviteState", id: "invite_1", durationMs: 2000, title: f.ready, subtitle: f.opening },
      { type: "aiMessage", id: "ask_1", durationMs: 3600, participant: "bridge", message: f.ask1 },
      { type: "rewrite", id: "rewrite_1", durationMs: 9000, participant: "him", raw: f.raw, mediated: f.mediated },
      { type: "jointMessage", id: "joint_her_1", durationMs: 4200, participant: "her", message: f.her2 },
      { type: "aiMessage", id: "ask_2", durationMs: 4000, participant: "bridge", message: f.ask2 },
      { type: "jointMessage", id: "joint_her_2", durationMs: 3400, participant: "her", message: f.her3 },
      { type: "jointMessage", id: "joint_him_2", durationMs: 3000, participant: "him", message: f.him2 },
      { type: "bridgeSummary", id: "agreed", durationMs: 5600, title: f.agreed, bullets: [f.deal] },
      { type: "endCard", id: "end_1", durationMs: 3000, title: f.end1, subtitle: f.end2, brand: "Bridge", cta: f.cta },
    ],
    participants: {
      him: { id: "him", displayName: t.story.daniel, role: "participantA" },
      her: { id: "her", displayName: t.story.maya, role: "participantB" },
      bridge: { id: "bridge", displayName: "Bridge", role: "mediator" },
    },
  };
}
