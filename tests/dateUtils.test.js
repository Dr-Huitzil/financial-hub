import test from "node:test";
import assert from "node:assert/strict";
import { parseLocalDate, formatLocalISODate } from "../src/utils/dateUtils.js";

test("parseLocalDate parses YYYY-MM-DD at local midnight without UTC day shift", () => {
  const d = parseLocalDate("2026-03-01");
  assert.equal(d.getFullYear(), 2026);
  assert.equal(d.getMonth(), 2);
  assert.equal(d.getDate(), 1);
  assert.equal(d.getHours(), 0);
});

test("parseLocalDate clones Date instances safely", () => {
  const original = new Date(2026, 4, 15, 13, 30);
  const cloned = parseLocalDate(original);
  assert.notEqual(cloned, original);
  assert.equal(cloned.getTime(), original.getTime());
});

test("formatLocalISODate pads month and day to YYYY-MM-DD", () => {
  const d = new Date(2026, 0, 5, 23, 59, 59);
  assert.equal(formatLocalISODate(d), "2026-01-05");
});
