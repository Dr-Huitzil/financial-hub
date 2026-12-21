import test from "node:test";
import assert from "node:assert/strict";
import {
  buildRuleFromTransaction,
  categorizeTransaction,
  findMatchingUncategorized,
} from "../src/domain/categorizationEngine.js";

test("word-boundary rules prevent ATT substring bug on Battle game and Back Market Groceries bug", () => {
  const battleTx = {
    rawDescription: "GOOGLE *The Battle Ca 855-836-3987 CA 10/13",
    description: "GOOGLE *The Battle Ca",
    amount: 11.99,
    direction: "out",
  };
  const battleRes = categorizeTransaction(battleTx);
  assert.equal(battleRes.type, "Expense");
  assert.equal(battleRes.category, "Hobbies & Games");

  const backMarketTx = {
    rawDescription: "BACK MARKET INC 364-264-4922 NY 02/16",
    description: "BACK MARKET INC",
    amount: 173.01,
    direction: "out",
  };
  const bmRes = categorizeTransaction(backMarketTx);
  assert.equal(bmRes.type, "Expense");
  assert.equal(bmRes.category, "Electronics");
});

test("direction guard prevents DEBIT at Clinica De Salud from matching Paycheck", () => {
  const debitClinic = {
    rawDescription: "CLINICA DE SALUD 05/05",
    description: "Clinica De Salud",
    amount: 45.0,
    direction: "out",
  };
  const res = categorizeTransaction(debitClinic);
  assert.equal(res.category, "Uncategorized");
  assert.equal(res.needsReview, true);

  const creditClinic = {
    rawDescription: "CLINICA DE SALUD PAYROLL PPD ID: 1942652757",
    description: "Clinica De Salud Payroll",
    amount: 2846.83,
    direction: "in",
  };
  const payRes = categorizeTransaction(creditClinic);
  assert.equal(payRes.type, "Income");
  assert.equal(payRes.category, "Paycheck");
});

test("amount bands split 912 Fastrip into Fuel (> $25) vs Snacks & Coffee (<= $25)", () => {
  const fuel = categorizeTransaction({
    rawDescription: "912 FASTRIP FOOD STORE GREENFIELD CA 12/03",
    description: "912 FASTRIP FOOD STORE",
    amount: 65.58,
    direction: "out",
  });
  assert.equal(fuel.category, "Fuel");

  const snack = categorizeTransaction({
    rawDescription: "912 FASTRIP FOOD 145 E GREENFIELD CA 12/18",
    description: "912 FASTRIP FOOD",
    amount: 3.05,
    direction: "out",
  });
  assert.equal(snack.category, "Snacks & Coffee");
});

test("ATM withdrawals and blind autopays stay flagged for review instead of guessing", () => {
  const atm = categorizeTransaction({
    rawDescription: "ATM WITHDRAWAL 001154 11/18502 EL CA",
    description: "ATM Withdrawal",
    amount: 1000,
    direction: "out",
  });
  assert.equal(atm.needsReview, true);
  assert.match(atm.needsReviewReason, /Rent|Spiritual|Cash/);

  const autopay = categorizeTransaction({
    rawDescription: "CHASE CREDIT CRD AUTOPAY PPD ID: 4760039224",
    description: "Chase Credit Card Autopay",
    amount: 170.3,
    direction: "out",
  });
  assert.equal(autopay.needsReview, true);
  assert.match(autopay.needsReviewReason, /Chase autopay/i);
});

test("user rules take precedence over defaults and batch-match uncategorized rows", () => {
  const tx = {
    id: "1",
    rawDescription: "Payment to Chase card ending in 6148 08/03",
    description: "Chase Card Payment (...6148)",
    merchantKey: "chase-card-6148",
    amount: 341.8,
    direction: "out",
    category: "Uncategorized",
  };
  const rule = buildRuleFromTransaction(tx, { type: "Debt", category: "Amazon Chase" });
  assert.equal(rule.pattern, "ending in 6148");

  const res = categorizeTransaction(tx, [rule]);
  assert.equal(res.type, "Debt");
  assert.equal(res.category, "Amazon Chase");
  assert.equal(res.isUserRule, true);

  const others = findMatchingUncategorized(
    [
      tx,
      { ...tx, id: "2", date: "2026-07-13", amount: 334.95 },
      { ...tx, id: "3", rawDescription: "Payment to Chase card ending in 0817 07/13", merchantKey: "chase-card-0817" },
    ],
    rule,
    "1"
  );
  assert.deepEqual(others.map((o) => o.id), ["2"]);
});
