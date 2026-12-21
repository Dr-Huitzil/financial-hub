import test from "node:test";
import assert from "node:assert/strict";
import {
  buildBackupPayload,
  buildExportFilename,
  escapeCsvField,
  filterTransactionsByYear,
  summarizeTransactions,
  transactionsToCsv,
} from "../src/utils/exportUtils.js";

test("escapeCsvField quotes commas, quotes, and newlines per RFC 4180", () => {
  assert.equal(escapeCsvField("Simple"), "Simple");
  assert.equal(escapeCsvField('He said "hi"'), '"He said ""hi"""');
  assert.equal(escapeCsvField("Salinas, CA"), '"Salinas, CA"');
  assert.equal(escapeCsvField("Line 1\nLine 2"), '"Line 1\nLine 2"');
  assert.equal(escapeCsvField(null), "");
});

test("filterTransactionsByYear returns all transactions when year is null", () => {
  const txs = [
    { id: "1", date: "2025-12-31", amount: 10 },
    { id: "2", date: "2026-01-02", amount: 20 },
  ];
  assert.equal(filterTransactionsByYear(txs, null).length, 2);
  assert.deepEqual(
    filterTransactionsByYear(txs, 2026).map((t) => t.id),
    ["2"]
  );
});

test("transactionsToCsv sorts newest-first and preserves Transfer fields", () => {
  const txs = [
    {
      id: "old",
      date: "2026-01-05",
      type: "Expense",
      category: "Groceries",
      amount: 42.5,
      account: "Checking",
      description: 'Foodsco, "Soledad"',
      person: "Ivan",
      paid: true,
    },
    {
      id: "new",
      date: "2026-12-18",
      type: "Transfer",
      category: "Transfer",
      amount: 1000,
      fromAccount: "Checking",
      toAccount: "Physical Cash",
      description: "ATM Withdrawal",
    },
  ];

  const csv = transactionsToCsv(txs);
  const lines = csv.split("\n");
  assert.equal(lines.length, 3);
  assert.equal(
    lines[0],
    "Date,Type,Category,Amount,Account,From Account,To Account,Description,Person,Paid,ID"
  );
  assert.equal(
    lines[1],
    "2026-12-18,Transfer,Transfer,1000.00,,Checking,Physical Cash,ATM Withdrawal,,,new"
  );
  assert.equal(
    lines[2],
    '2026-01-05,Expense,Groceries,42.50,Checking,,,"Foodsco, ""Soledad""",Ivan,true,old'
  );
});

test("summarizeTransactions calculates range, year/type counts, and uncategorized total", () => {
  const txs = [
    { date: "2025-11-10", type: "Expense", category: "Uncategorized", amount: 15.25 },
    { date: "2026-03-01", type: "Expense", category: "Uncategorized", amount: -10.5 },
    { date: "2026-03-02", type: "Income", category: "Paycheck 1", amount: 2500 },
  ];

  const s = summarizeTransactions(txs);
  assert.equal(s.totalCount, 3);
  assert.equal(s.earliestDate, "2025-11-10");
  assert.equal(s.latestDate, "2026-03-02");
  assert.equal(s.uncategorizedCount, 2);
  assert.equal(s.uncategorizedTotal, 25.75);
  assert.deepEqual(s.byYear, { 2025: 1, 2026: 2 });
  assert.deepEqual(s.byType, { Expense: 2, Income: 1 });
});

test("buildBackupPayload scopes transactions and upcoming payments cleanly", () => {
  const payload = buildBackupPayload({
    transactions: [
      { id: "a", date: "2025-06-04", type: "Expense", category: "Fuel", amount: 40 },
      { id: "b", date: "2026-12-18", type: "Expense", category: "Groceries", amount: 81.29 },
    ],
    goals: [{ id: 1, name: "Emergency Fund", target: 10000, current: 4500 }],
    upcomingPayments: [
      { id: 1, name: "Old Bill", dueDate: "2025-05-01" },
      { id: 2, name: "Rent", dueDate: "2026-01-05" },
    ],
    categories: { Expense: ["Fuel", "Groceries"], Income: ["Paycheck 1"] },
    creditCards: [{ id: "cc1", name: "Discover It", limit: 5000, balance: 200 }],
    budgetLimits: { Groceries: 450 },
    startingBalances: { Checking: 100 },
    isDemoMode: false,
    scopeYear: 2026,
    exportedAt: "2026-12-19T17:00:00.000Z",
  });

  assert.equal(payload.schemaVersion, 1);
  assert.equal(payload.source, "firebase");
  assert.equal(payload.scopeYear, 2026);
  assert.equal(payload.transactions.length, 1);
  assert.equal(payload.transactions[0].id, "b");
  assert.equal(payload.upcomingPayments.length, 1);
  assert.equal(payload.summary.categoryCount, 3);
  assert.equal(payload.summary.savingsGoalsCount, 1);
  assert.equal(payload.summary.creditCardsCount, 1);
  assert.equal(payload.settings.startingBalances.Checking, 100);
});

test("buildExportFilename formats scope and local date cleanly", () => {
  const fixedDate = new Date(2026, 11, 19); // Dec 19, 2026
  assert.equal(buildExportFilename("backup", "json", null, fixedDate), "cove-backup-all-2026-12-19.json");
  assert.equal(buildExportFilename("transactions", "csv", 2026, fixedDate), "cove-transactions-2026-2026-12-19.csv");
});
