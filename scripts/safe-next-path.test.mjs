// Run with: node --test scripts/safe-next-path.test.mjs
import assert from "node:assert/strict";
import test from "node:test";
import { safeNextPath } from "../lib/safe-next-path.ts";

test("safeNextPath keeps Loopin paths", () => {
  for (const path of ["/", "/start", "/?view=following", "/threads/1?a=//b#reply"])
    assert.equal(safeNextPath(path), path);
});

test("safeNextPath refuses to leave Loopin", () => {
  for (const next of [
    null,
    "",
    "start",
    "https://evil.test",
    "javascript:alert(1)",
    "//evil.test",
    "///evil.test",
    "//",
    "/\\evil.test",
    "/\t/evil.test",
    "/\n/evil.test",
    "/..//evil.test",
    "/a/..//evil.test",
    "/%2e%2e//evil.test",
  ])
    assert.equal(safeNextPath(next), "/", JSON.stringify(next));
});
