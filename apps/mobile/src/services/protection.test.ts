import assert from "node:assert/strict";
import test from "node:test";

import {
  DEFAULT_STOP_PROTECTION_STATE,
  STOP_PROTECTION_WINDOW_MS,
  getProtectionState,
} from "./protection";

test("marks protection as paused while the 24-hour stop window is active", () => {
  const now = 5_000_000;
  const startedAt = now - 60_000;

  const state = getProtectionState({
    stopProtection: {
      active: true,
      startedAt,
      reason: "Technical testing",
    },
    now,
  });

  assert.equal(state.protectionActive, false);
  assert.equal(state.pauseExpired, false);
  assert.equal(state.remainingMs, STOP_PROTECTION_WINDOW_MS - 60_000);
  assert.deepEqual(state.normalizedStopProtection, {
    active: true,
    startedAt,
    reason: "Technical testing",
  });
});

test("reactivates protection and clears stale pause state after the stop window expires", () => {
  const now = 10_000_000;
  const startedAt = now - STOP_PROTECTION_WINDOW_MS - 1;

  const state = getProtectionState({
    stopProtection: {
      active: true,
      startedAt,
      reason: "Temporary need",
    },
    now,
  });

  assert.equal(state.protectionActive, true);
  assert.equal(state.pauseExpired, true);
  assert.equal(state.remainingMs, 0);
  assert.deepEqual(state.normalizedStopProtection, DEFAULT_STOP_PROTECTION_STATE);
});
