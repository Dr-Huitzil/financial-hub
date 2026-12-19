import test from "node:test";
import assert from "node:assert/strict";
import { aggregateFinancialData } from "../src/data/financialDataSync.js";

test("aggregateFinancialData avoids hardcoded Jan/Feb savings and 4500 fallback on blank slate", () => {
  const result = aggregateFinancialData([], [], {}, 2026);

  assert.equal(result.cashFlowSummary.totalIncome, 0);
  assert.equal(result.cashFlowSummary.totalRemaining, 0);
  assert.equal(result.monthlyBudgets[0].savings, 0);
  assert.equal(result.monthlyBudgets[1].savings, 0);
  assert.equal(result.investmentGrowthData[0].balance, 0);
  assert.equal(result.categoryBreakdown[0].category, "No Ledger Data");
});

test("aggregateFinancialData tracks Savings Pool transfers without double-counting in categoryBreakdown", () => {
  const txs = [
    { date: "2026-02-05", type: "Income", category: "Paycheck 1", amount: 2000, account: "Checking" },
    { date: "2026-02-06", type: "Transfer", category: "Transfer", amount: 250, fromAccount: "Checking", toAccount: "Savings" },
    { date: "2026-02-07", type: "Expense", category: "Groceries", amount: 100, account: "Checking" },
  ];

  const result = aggregateFinancialData(txs, [], { Checking: 0, "Savings Pool": 0 }, 2026);
  assert.equal(result.monthlyBudgets[1].income, 2000);
  assert.equal(result.monthlyBudgets[1].expenses, 100);
  assert.equal(result.monthlyBudgets[1].savings, 250);
  assert.deepEqual(
    result.categoryBreakdown.map((c) => c.category),
    ["Groceries"]
  );
  assert.ok(result.investmentGrowthData[0].balance > 250);
});
