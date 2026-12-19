import assert from "node:assert/strict";
import test from "node:test";
import { DEMO_RECORDS } from "../../lib/services/demo-data.ts";
import { computeMonthlyStats, getNextIdStart } from "../../lib/utils/date.ts";

test("computeMonthlyStats aggregates demo records chronologically", () => {
  const stats = computeMonthlyStats(DEMO_RECORDS);
  assert.equal(stats.length, 12);
  assert.equal(stats[0]?.month, "2026-01");
  assert.equal(stats[11]?.month, "2026-12");

  const march = stats.find((m) => m.month === "2026-03");
  assert.ok(march && march.avgMood !== null && march.avgMood < 2);
});

test("getNextIdStart advances past highest existing evidence ID", () => {
  assert.equal(getNextIdStart(DEMO_RECORDS), 21);
  assert.equal(getNextIdStart([]), 1);
});
