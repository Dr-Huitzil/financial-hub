import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeAccountName,
  calculateAccountBalance,
  calculateAllAccountBalances,
  calculateDailyRunningBalancePoints,
  getUnpaidObligations,
} from "../src/domain/ledgerMath.js";

test("normalizeAccountName maps legacy 'Savings' to 'Savings Pool'", () => {
  assert.equal(normalizeAccountName("Savings"), "Savings Pool");
  assert.equal(normalizeAccountName("Checking"), "Checking");
  assert.equal(normalizeAccountName(""), "Checking");
});

test("calculateAllAccountBalances handles transfers, prior-year rollover, and future-year exclusion", () => {
  const txs = [
    { date: "2025-12-30", type: "Income", amount: 1000, account: "Checking" },
    { date: "2026-01-05", type: "Expense", amount: 150, account: "Checking" },
    { date: "2026-01-10", type: "Transfer", amount: 300, fromAccount: "Checking", toAccount: "Savings" },
    { date: "2026-01-12", type: "Transfer", amount: 50, fromAccount: "Checking", toAccount: "Physical Cash" },
    { date: "2027-01-01", type: "Income", amount: 9999, account: "Checking" },
  ];

  const balances2026 = calculateAllAccountBalances(txs, { Checking: 200, "Savings Pool": 100 }, 2026);
  assert.equal(balances2026.Checking, 700);
  assert.equal(balances2026["Savings Pool"], 400);
  assert.equal(balances2026["Physical Cash"], 50);

  assert.equal(
    calculateAccountBalance(txs, "Checking", { Checking: 200 }, 2026),
    700
  );
});

test("calculateDailyRunningBalancePoints aggregates multiple transactions per day and rolls over prior years", () => {
  const txs = [
    { date: "2025-12-20", type: "Income", amount: 500, account: "Checking" },
    { date: "2026-02-02", type: "Expense", amount: 40, account: "Checking" },
    { date: "2026-02-01", type: "Income", amount: 200, account: "Checking" },
    { date: "2026-02-01", type: "Bill", amount: 50, account: "Checking" },
  ];

  const points = calculateDailyRunningBalancePoints(txs, { Checking: 100 }, 2026);
  assert.deepEqual(points, [
    { day: "02-01", balance: 750 },
    { day: "02-02", balance: 710 },
  ]);
});

test("getUnpaidObligations retains overdue unpaid bills and excludes paid/income/other years", () => {
  const payments = [
    { id: 1, name: "Overdue Bill", dueDate: "2026-01-01", paid: false, isIncome: false },
    { id: 2, name: "Paid Bill", dueDate: "2026-01-05", paid: true, isIncome: false },
    { id: 3, name: "Paycheck", dueDate: "2026-01-07", paid: false, isIncome: true },
    { id: 4, name: "Future Bill", dueDate: "2026-12-31", paid: false, isIncome: false },
    { id: 5, name: "Next Year Bill", dueDate: "2027-01-02", paid: false, isIncome: false },
    { id: 6, name: "Unscheduled", dueDate: "", paid: false, isIncome: false },
  ];

  const result = getUnpaidObligations(payments, 2026);
  assert.deepEqual(
    result.map((p) => p.id),
    [1, 4]
  );
});
