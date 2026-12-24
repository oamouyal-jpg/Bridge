import type { BridgeMessages } from "@/lib/i18n/schema";
import type { ScreenplayManifest } from "./types";
import { ROMANTIC_RECONNECTION_ID, romanticReconnection } from "./romanticReconnection01";
import { safetyLoop01 } from "./safetyLoop01";

/** First one is what /demo opens with. The others are in English only. */
export function screenplays(t: BridgeMessages): ScreenplayManifest[] {
  return [romanticReconnection(t), safetyLoop01];
}

export { ROMANTIC_RECONNECTION_ID };
export type { ScreenplayManifest, ScreenplayStep } from "./types";
export { useScreenplayPlayback } from "./useScreenplayPlayback";
export type { ScreenplayPlayback } from "./useScreenplayPlayback";
