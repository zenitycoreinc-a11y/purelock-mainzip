import assert from "node:assert/strict";
import test from "node:test";

import { getResolvedAppearance } from "./appearance";

test("uses the persisted light preference over the device setting", () => {
  assert.equal(getResolvedAppearance("dark", "light"), "light");
});

test("uses the device setting when preference is system", () => {
  assert.equal(getResolvedAppearance("dark", "system"), "dark");
  assert.equal(getResolvedAppearance("light", "system"), "light");
});

test("falls back to light when the device setting is unavailable", () => {
  assert.equal(getResolvedAppearance(null, "system"), "light");
});
