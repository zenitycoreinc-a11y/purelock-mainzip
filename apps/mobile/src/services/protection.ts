import type { StopProtectionState } from "@/services/storage";

export const STOP_PROTECTION_WINDOW_MS = 24 * 60 * 60 * 1000;

export const DEFAULT_STOP_PROTECTION_STATE: StopProtectionState = {
  active: false,
  startedAt: null,
  reason: "",
};

interface GetProtectionStateOptions {
  stopProtection: StopProtectionState;
  now?: number;
}

export interface ProtectionStateSnapshot {
  protectionActive: boolean;
  pauseExpired: boolean;
  remainingMs: number;
  normalizedStopProtection: StopProtectionState;
}

export function getProtectionState({
  stopProtection,
  now = Date.now(),
}: GetProtectionStateOptions): ProtectionStateSnapshot {
  if (!stopProtection.active || stopProtection.startedAt === null) {
    return {
      protectionActive: true,
      pauseExpired: false,
      remainingMs: 0,
      normalizedStopProtection: DEFAULT_STOP_PROTECTION_STATE,
    };
  }

  const elapsedMs = Math.max(0, now - stopProtection.startedAt);
  const remainingMs = Math.max(0, STOP_PROTECTION_WINDOW_MS - elapsedMs);
  const pauseExpired = remainingMs === 0;

  return {
    protectionActive: pauseExpired,
    pauseExpired,
    remainingMs,
    normalizedStopProtection: pauseExpired
      ? DEFAULT_STOP_PROTECTION_STATE
      : stopProtection,
  };
}

export function formatPauseCountdown(
  startedAt: number | null,
  now = Date.now(),
): string {
  if (startedAt === null) {
    return "00:00:00";
  }

  const remaining = Math.max(
    0,
    STOP_PROTECTION_WINDOW_MS - Math.max(0, now - startedAt),
  );
  const hours = Math.floor(remaining / 3_600_000);
  const minutes = Math.floor((remaining % 3_600_000) / 60_000);
  const seconds = Math.floor((remaining % 60_000) / 1_000);

  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}
