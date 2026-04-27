import assert from "node:assert/strict";
import test from "node:test";

import { evaluateBrowserInput } from "./browserRules";

test("blocks explicit searches while browser protection is active", () => {
  const decision = evaluateBrowserInput("watch porn", {
    dnsBlocking: true,
    keywordFiltering: true,
    safeBrowser: true,
    protectionActive: true,
  });

  assert.equal(decision.kind, "blocked");
  if (decision.kind !== "blocked") {
    throw new Error("Expected blocked decision");
  }
  assert.equal(decision.eventType, "search");
  assert.equal(decision.item, "watch porn");
  assert.match(decision.reason, /restricted search term/i);
});

test("blocks explicit domains while browser protection is active", () => {
  const decision = evaluateBrowserInput("pornhub.com", {
    dnsBlocking: true,
    keywordFiltering: true,
    safeBrowser: true,
    protectionActive: true,
  });

  assert.equal(decision.kind, "blocked");
  if (decision.kind !== "blocked") {
    throw new Error("Expected blocked decision");
  }
  assert.equal(decision.eventType, "website");
  assert.equal(decision.item, "pornhub.com");
  assert.match(decision.reason, /blocked domain list/i);
});

test("allows the same domain when protection is paused", () => {
  const decision = evaluateBrowserInput("pornhub.com", {
    dnsBlocking: true,
    keywordFiltering: true,
    safeBrowser: true,
    protectionActive: false,
  });

  assert.equal(decision.kind, "allowed");
  if (decision.kind !== "allowed") {
    throw new Error("Expected allowed decision");
  }
  assert.equal(decision.url, "https://pornhub.com");
});

test("returns a disabled state when the safe browser layer is switched off", () => {
  const decision = evaluateBrowserInput("wikipedia.org", {
    dnsBlocking: true,
    keywordFiltering: true,
    safeBrowser: false,
    protectionActive: true,
  });

  assert.deepEqual(decision, {
    kind: "disabled",
    reason: "Safe Browser is turned off in Settings.",
  });
});

test("converts plain search text into a safe-search url", () => {
  const decision = evaluateBrowserInput("deep work playlist", {
    dnsBlocking: true,
    keywordFiltering: true,
    safeBrowser: true,
    protectionActive: true,
  });

  assert.equal(decision.kind, "allowed");
  if (decision.kind !== "allowed") {
    throw new Error("Expected allowed decision");
  }
  assert.equal(decision.isSearch, true);
  assert.match(decision.url, /^https:\/\/www\.google\.com\/search\?/);
  assert.match(decision.url, /safe=active/);
});
