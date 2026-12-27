// Run with: node --test scripts/since-label.test.mjs
import assert from "node:assert/strict";
import test from "node:test";

import { sinceLabel } from "../lib/since-label.ts";

const now = "2026-12-27T20:00:00Z";

test("names the day the way a person would", () => {
  assert.equal(sinceLabel("2026-12-27T01:00:00Z", now, "UTC"), "earlier today");
  assert.equal(sinceLabel("2026-12-26T23:59:00Z", now, "UTC"), "yesterday");
  assert.equal(sinceLabel("2026-12-24T09:00:00Z", now, "UTC"), "Thursday");
  // A week ago would repeat today's name.
  assert.equal(sinceLabel("2026-12-20T09:00:00Z", now, "UTC"), "20 December");
});

test("uses the reader's own midnight", () => {
  // 20:00 UTC on the 27th is already the 28th in India.
  assert.equal(sinceLabel("2026-12-27T17:00:00Z", now, "Asia/Kolkata"), "yesterday");
  assert.equal(sinceLabel("2026-12-27T19:00:00Z", now, "Asia/Kolkata"), "earlier today");
});
