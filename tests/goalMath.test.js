import test from "node:test";
import assert from "node:assert/strict";
import { calculateGoalContribution } from "../src/domain/goalMath.js";

test("calculateGoalContribution returns null when targetDate or target missing", () => {
  assert.equal(calculateGoalContribution({ target: 1000, current: 0, targetDate: "" }), null);
  assert.equal(calculateGoalContribution({ target: 0, current: 0, targetDate: "2026-12-31" }), null);
});

test("calculateGoalContribution calculates daily, weekly, and monthly rates cleanly", () => {
  const today = new Date(2026, 0, 1); // Jan 1, 2026
  const daily = calculateGoalContribution({
    target: 310,
    current: 10,
    targetDate: "2026-01-31",
    frequency: "daily",
    today,
  });
  assert.equal(daily, 10);

  const weekly = calculateGoalContribution({
    target: 200,
    current: 0,
    targetDate: "2026-01-15",
    frequency: "weekly",
    today,
  });
  assert.equal(weekly, 100);

  const monthly = calculateGoalContribution({
    target: 1200,
    current: 600,
    targetDate: "2026-07-01",
    frequency: "monthly",
    today,
  });
  assert.equal(monthly, 100);
});

test("calculateGoalContribution clamps overdue target dates to 1 period and met goals to 0", () => {
  const today = new Date(2026, 5, 1);
  assert.equal(
    calculateGoalContribution({
      target: 500,
      current: 200,
      targetDate: "2026-01-01",
      frequency: "monthly",
      today,
    }),
    300
  );
  assert.equal(
    calculateGoalContribution({
      target: 500,
      current: 700,
      targetDate: "2026-12-01",
      frequency: "monthly",
      today,
    }),
    0
  );
});
