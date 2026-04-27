import assert from "node:assert/strict";
import test from "node:test";

import {
  DASHBOARD_HEADER_ACTION,
  getVisibleBottomTabRoutes,
} from "./tabNavigation";

test("keeps settings out of the bottom tab bar", () => {
  assert.deepEqual(getVisibleBottomTabRoutes(), [
    "index",
    "statistics",
    "browser",
    "focus",
  ]);
});

test("routes the dashboard header action to settings", () => {
  assert.deepEqual(DASHBOARD_HEADER_ACTION, {
    accessibilityLabel: "Open settings",
    icon: "cog-outline",
    href: "/(tabs)/settings",
  });
});
