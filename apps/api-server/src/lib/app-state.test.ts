import assert from "node:assert/strict";
import test from "node:test";

import { AppStateInputError, createAppStateService } from "./app-state";

test("creates default state for a new install", async () => {
  const service = await createAppStateService({ persistence: "memory" });

  const state = await service.getState("install-1");

  assert.equal(state.installId, "install-1");
  assert.equal(state.settings.safeBrowser, true);
  assert.equal(state.settings.appearanceMode, "system");
  assert.equal(state.stats.allTimeBlocked, 0);
  assert.equal(state.stats.interventions, 0);
  assert.equal(state.stats.focusSessionsCompleted, 0);
  assert.equal(state.focus.active, false);
});

test("falls back to memory persistence when DATABASE_URL is not configured", async () => {
  const originalDatabaseUrl = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;

  try {
    const service = await createAppStateService();
    const state = await service.updateSettings("install-1", {
      safeBrowser: false,
      appearanceMode: "dark",
    });

    assert.equal(state.settings.safeBrowser, false);
    assert.equal(state.settings.appearanceMode, "dark");
  } finally {
    if (originalDatabaseUrl) {
      process.env.DATABASE_URL = originalDatabaseUrl;
    }
  }
});

test("persists settings updates for an install", async () => {
  const service = await createAppStateService({ persistence: "memory" });

  const state = await service.updateSettings("install-1", {
    safeBrowser: false,
    appearanceMode: "dark",
  });

  assert.equal(state.settings.safeBrowser, false);
  assert.equal(state.settings.appearanceMode, "dark");
  assert.equal(state.settings.keywordFiltering, true);
});

test("records block events and updates statistics totals", async () => {
  const service = await createAppStateService({ persistence: "memory" });

  const state = await service.recordBlockEvent("install-1", {
    type: "website",
    item: "example.com",
    reason: "Blocked domain",
  });

  assert.equal(state.stats.allTimeBlocked, 1);
  assert.equal(state.stats.todayBlocked, 1);
  assert.equal(state.stats.blockedWebsites, 1);
  assert.equal(state.stats.events.length, 1);
  assert.equal(state.stats.events[0]?.item, "example.com");
});

test("tracks search interventions when block events come from live intercepts", async () => {
  const service = await createAppStateService({ persistence: "memory" });

  const state = await service.recordBlockEvent("install-1", {
    type: "search",
    item: "unsafe search",
    reason: 'Live intercept: blocked keyword "escort"',
  });

  assert.equal(state.stats.blockedSearches, 1);
  assert.equal(state.stats.interventions, 1);
});

test("counts completed focus sessions when a full session ends", async () => {
  const service = await createAppStateService({ persistence: "memory" });

  await service.updateFocus("install-1", {
    active: true,
    startTime: Date.now() - 31 * 60_000,
    duration: 30,
    blockedApps: ["TikTok"],
  });

  const state = await service.updateFocus("install-1", {
    active: false,
    startTime: null,
  });

  assert.equal(state.focus.active, false);
  assert.equal(state.stats.focusSessionsCompleted, 1);
});

test("does not count focus sessions when they end early", async () => {
  const service = await createAppStateService({ persistence: "memory" });

  await service.updateFocus("install-1", {
    active: true,
    startTime: Date.now(),
    duration: 30,
    blockedApps: ["TikTok"],
  });

  const state = await service.updateFocus("install-1", {
    active: false,
    startTime: null,
  });

  assert.equal(state.stats.focusSessionsCompleted, 0);
});

test("generates and stores accountability invite codes", async () => {
  const service = await createAppStateService({ persistence: "memory" });

  const invite = await service.createInvite("install-1");
  const state = await service.getState("install-1");

  assert.equal(invite.installId, "install-1");
  assert.match(invite.code, /^[A-Z0-9]{6}$/);
  assert.equal(state.accountability.inviteCode, invite.code);
});

test("links and unlinks accountability partner after invite generation", async () => {
  const service = await createAppStateService({ persistence: "memory" });

  await service.createInvite("install-1");
  const linked = await service.linkAccountabilityPartner("install-1", {
    name: "Alex",
    contact: "alex@example.com",
  });
  const unlinked = await service.unlinkAccountabilityPartner("install-1");

  assert.equal(linked.accountability.linked, true);
  assert.equal(linked.accountability.name, "Alex");
  assert.equal(linked.accountability.contact, "alex@example.com");
  assert.equal(typeof linked.accountability.linkedAt, "number");

  assert.equal(unlinked.accountability.linked, false);
  assert.equal(unlinked.accountability.name, "");
  assert.equal(unlinked.accountability.contact, "");
  assert.equal(unlinked.accountability.inviteCode, "");
  assert.equal(unlinked.accountability.linkedAt, null);
});

test("prevents partner linking before invite code generation", async () => {
  const service = await createAppStateService({ persistence: "memory" });

  await assert.rejects(
    () =>
      service.linkAccountabilityPartner("install-1", {
        name: "Alex",
        contact: "alex@example.com",
      }),
    (error: unknown) =>
      error instanceof AppStateInputError && error.code === "missing_invite_code",
  );
});

test("resets stats without changing other install state", async () => {
  const service = await createAppStateService({ persistence: "memory" });

  await service.updateSettings("install-1", {
    appearanceMode: "dark",
  });
  await service.recordBlockEvent("install-1", {
    type: "search",
    item: "unsafe search",
    reason: "Live intercept: blocked keyword",
  });

  const state = await service.resetStats("install-1");

  assert.equal(state.settings.appearanceMode, "dark");
  assert.equal(state.stats.allTimeBlocked, 0);
  assert.equal(state.stats.interventions, 0);
  assert.equal(state.stats.focusSessionsCompleted, 0);
  assert.equal(state.stats.events.length, 0);
});
