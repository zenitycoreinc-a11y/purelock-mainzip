import assert from "node:assert/strict";
import test from "node:test";

import {
  buildInstallHeaders,
  isRemoteSyncConfigured,
  mergeRemoteSnapshot,
} from "./sync";

test("detects when remote sync is configured", () => {
  assert.equal(isRemoteSyncConfigured(undefined), false);
  assert.equal(isRemoteSyncConfigured(""), false);
  assert.equal(isRemoteSyncConfigured("https://api.example.com"), true);
});

test("builds install headers for state requests", () => {
  assert.deepEqual(buildInstallHeaders("install-123"), {
    "x-install-id": "install-123",
  });
});

test("merges remote state slices into local app state", () => {
  const merged = mergeRemoteSnapshot({
    installId: "install-1",
    settings: {
      dnsBlocking: true,
      keywordFiltering: true,
      imageDetection: false,
      appBlocking: true,
      safeBrowser: false,
      appearanceMode: "dark",
    },
    focus: {
      active: true,
      startTime: 123,
      duration: 30,
      blockedApps: ["TikTok"],
    },
    accountability: {
      linked: false,
      name: "",
      contact: "",
      inviteCode: "ABC123",
      linkedAt: null,
    },
    stats: {
      todayBlocked: 1,
      weekBlocked: 2,
      monthBlocked: 3,
      allTimeBlocked: 4,
      blockedWebsites: 1,
      blockedSearches: 1,
      filteredImages: 1,
      blockedApps: 1,
      interventions: 1,
      focusSessionsCompleted: 2,
      events: [],
      lastReset: "Mon Apr 20 2026",
      currentStreak: 2,
      lastActiveDate: "Mon Apr 20 2026",
    },
  });

  assert.equal(merged.settings.appearanceMode, "dark");
  assert.equal(merged.focus.active, true);
  assert.equal(merged.accountability.inviteCode, "ABC123");
  assert.equal(merged.stats.allTimeBlocked, 4);
  assert.equal(merged.stats.interventions, 1);
  assert.equal(merged.stats.focusSessionsCompleted, 2);
});
