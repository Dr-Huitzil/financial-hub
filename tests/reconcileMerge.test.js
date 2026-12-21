import test from "node:test";
import assert from "node:assert/strict";
import { parseChaseCheckingCsv } from "../src/domain/csvParser.js";
import {
  detectPassThroughZellePairs,
  reconcileChaseImport,
} from "../src/domain/reconcileMerge.js";

test("reconcileChaseImport preserves human notes via fuzzy match and flags known historical bugs", () => {
  const chaseCsv = [
    "Details,Posting Date,Description,Amount,Type,Balance,Check or Slip #",
    'DEBIT,06/25/2026,"Zelle payment to Jessica 29754137496",-105.00,QUICKPAY_DEBIT,27582.92,,',
    'DEBIT,02/17/2026,"BACK MARKET INC 364-264-4922 NY 02/16",-173.01,DEBIT_CARD,10180.41,,',
    'DEBIT,10/14/2025,"GOOGLE *The Battle Ca 855-836-3987 CA 10/13",-11.99,DEBIT_CARD,6016.39,,',
    'CREDIT,09/30/2025,"ROBERT HALF INC. PAYROLL PPD ID: 1941648701",888.88,ACH_CREDIT,6929.55,,',
    'DEBIT,04/06/2026,"Payment to Chase card ending in 0817 04/06",-168.20,LOAN_PMT,16786.07,,',
    'DEBIT,12/18/2026,"FOODSCO #0387 SOLEDAD CA 12/18",-81.29,DEBIT_CARD,44926.52,,',
  ].join("\n");

  const chaseRows = parseChaseCheckingCsv(chaseCsv);
  const existing = [
    { id: "jessica-nails", date: "2026-06-25", type: "Expense", category: "Jessica", amount: 105, description: "Nails" },
    { id: "bm", date: "2026-02-17", type: "Expense", category: "Groceries", amount: 173.01, description: "Back Market Inc Ny" },
    { id: "battle", date: "2025-10-14", type: "Bill", category: "WiFi", amount: 11.99, description: "AT&T" },
    { id: "rh", date: "2025-09-30", type: "Income", category: "Weekly Paycheck", amount: 888.88, description: "Clinica De Salud" },
    { id: "chase-tx", date: "2026-04-06", type: "Expense", category: "Uncategorized", amount: 168.2, description: "Transaction" },
  ];

  const result = reconcileChaseImport({ chaseRows, existingTransactions: existing });

  // Jessica "Nails" kept with zero conflict
  assert.equal(result.matchedNoConflict.length, 1);
  assert.equal(result.matchedNoConflict[0].preservedNote, "Nails");

  // 4 conflicts surfaced clearly (Back Market, Battle/AT&T, Robert Half, lost "Transaction")
  assert.equal(result.conflicts.length, 4);
  const bmConflict = result.conflicts.find((c) => c.existingId === "bm");
  assert.equal(bmConflict.patch.category, "Electronics");

  const battleConflict = result.conflicts.find((c) => c.existingId === "battle");
  assert.equal(battleConflict.patch.category, "Hobbies & Games");

  const rhConflict = result.conflicts.find((c) => c.existingId === "rh");
  assert.equal(rhConflict.patch.description, "Robert Half Payroll");

  const chaseTxConflict = result.conflicts.find((c) => c.existingId === "chase-tx");
  assert.equal(chaseTxConflict.patch.description, "Chase Card Payment (...0817)");

  // Missing Dec 18 row imported cleanly as new auto-categorized Groceries
  assert.equal(result.newAutoCategorized.length, 1);
  assert.equal(result.newAutoCategorized[0].category, "Groceries");
  assert.equal(result.stats.closingBalance, 44926.52);
});

test("detectPassThroughZellePairs marks same-day net-zero Zelle round trips", () => {
  const csv = [
    "Details,Posting Date,Description,Amount,Type,Balance,Check or Slip #",
    'DEBIT,08/28/2026,"Zelle payment to Gery Solis 30588625174",-300.00,QUICKPAY_DEBIT,31489.61,,',
    'CREDIT,08/28/2026,"Zelle payment from GERARDO SOLIS 30593615386",300.00,QUICKPAY_CREDIT,31794.61,,',
  ].join("\n");
  const rows = parseChaseCheckingCsv(csv);
  const pairs = detectPassThroughZellePairs(rows);
  assert.equal(pairs.size, 2);

  const result = reconcileChaseImport({ chaseRows: rows, existingTransactions: [] });
  assert.equal(result.stats.passThroughPairsCount, 1);
  assert.equal(result.newAutoCategorized.length, 2);
  assert.equal(result.newAutoCategorized[0].type, "Transfer");
  assert.equal(result.newAutoCategorized[0].category, "Reimbursed / Net-Zero");
});
