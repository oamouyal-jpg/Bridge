import type { ScreenplayManifest } from "./types";
import { romanticReconnection01 } from "./romanticReconnection01";
import { safetyLoop01 } from "./safetyLoop01";

export const SCREENPLAY_MANIFESTS: ScreenplayManifest[] = [safetyLoop01, romanticReconnection01];

export function getScreenplayById(id: string): ScreenplayManifest | undefined {
  return SCREENPLAY_MANIFESTS.find((m) => m.id === id);
}

export { romanticReconnection01, safetyLoop01 };
export type { ScreenplayManifest, ScreenplayStep } from "./types";
export { useScreenplayPlayback } from "./useScreenplayPlayback";
export type { ScreenplayPlayback } from "./useScreenplayPlayback";
