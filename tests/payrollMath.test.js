import test from "node:test";
import assert from "node:assert/strict";
import {
  getBiWeeklyPaydatesInMonth,
  getExpectedIncomeForMonth,
  getPaydayDetailsForMonth,
  isThreePaycheckBonusMonth,
} from "../src/domain/payrollMath.js";

test("semi-monthly clamps day 31 to February 28 in non-leap year", () => {
  const streams = [
    { id: "s1", name: "Salary", amount: 1500, type: "semi-monthly", dates: [15, 31] },
  ];
  const details = getPaydayDetailsForMonth(streams, 1, 2026); // Feb 2026
  assert.equal(details.length, 2);
  assert.equal(details[0].date.getDate(), 15);
  assert.equal(details[1].date.getDate(), 28);
  assert.equal(getExpectedIncomeForMonth(streams, 1, 2026), 3000);
});

test("bi-weekly detects 3-paycheck bonus month accurately", () => {
  // 2026-01-02 is a Friday; Jan 2026 has 2, 16, 30 (3 Fridays)
  const streams = [
    { id: "bw1", name: "Bi-Weekly", amount: 1000, type: "bi-weekly", anchorDate: "2026-01-02" },
  ];
  const janDates = getBiWeeklyPaydatesInMonth("2026-01-02", 0, 2026);
  assert.equal(janDates.length, 3);
  assert.equal(isThreePaycheckBonusMonth(streams, 0, 2026), true);
  assert.equal(getExpectedIncomeForMonth(streams, 0, 2026), 3000);

  // Feb 2026 has 13 and 27 (2 Fridays)
  const febDates = getBiWeeklyPaydatesInMonth("2026-01-02", 1, 2026);
  assert.equal(febDates.length, 2);
  assert.equal(isThreePaycheckBonusMonth(streams, 1, 2026), false);
});

test("bi-weekly ignores streams with missing anchorDate", () => {
  const streams = [{ id: "bw-empty", name: "Pending", amount: 2000, type: "bi-weekly", anchorDate: "" }];
  assert.equal(getExpectedIncomeForMonth(streams, 0, 2026), 0);
  assert.deepEqual(getPaydayDetailsForMonth(streams, 0, 2026), []);
});
