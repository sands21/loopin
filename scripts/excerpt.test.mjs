// Run with: node --test scripts/excerpt.test.mjs
import assert from "node:assert/strict";
import test from "node:test";
import { plainExcerpt } from "../lib/excerpt.ts";

test("plainExcerpt removes formatting and keeps ordinary punctuation", () => {
  for (const [source, expected] of [
    ["only touched **exposure**.", "only touched exposure."],
    ["*so* good, _really_", "so good, really"],
    ["see [the docs](https://a.b/c) now", "see the docs now"],
    ["> quoted\n\n- one\n- two", "quoted one two"],
    ["use `npm run dev`", "use npm run dev"],
    ["cut off **half way…", "cut off half way…"],
    ["cut link [name](https://exam…", "cut link name"],
    ["2 * 3 = 6, snake_case, a-b", "2 * 3 = 6, snake_case, a-b"],
  ])
    assert.equal(plainExcerpt(source), expected);
});
