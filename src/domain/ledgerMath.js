import { parseLocalDate } from "../utils/dateUtils.js";

/**
 * Normalize legacy account names (e.g. "Savings" -> "Savings Pool").
 */
export function normalizeAccountName(accountName) {
  if (!accountName) return "Checking";
  if (accountName === "Savings") return "Savings Pool";
  return accountName;
}

/**
 * Apply a single transaction's effect to an account balance map.
 */
function applyTransactionToBalances(balances, tx) {
  const amt = parseFloat(tx.amount || 0);
  if (!Number.isFinite(amt)) return;

  if (tx.type === "Transfer") {
    if (tx.toAccount) {
      const toAcct = normalizeAccountName(tx.toAccount);
      balances[toAcct] = (balances[toAcct] || 0) + amt;
    }
    if (tx.fromAccount) {
      const fromAcct = normalizeAccountName(tx.fromAccount);
      balances[fromAcct] = (balances[fromAcct] || 0) - amt;
    }
    return;
  }

  const acct = normalizeAccountName(tx.account || "Checking");
  if (tx.type === "Income") {
    balances[acct] = (balances[acct] || 0) + amt;
  } else {
    balances[acct] = (balances[acct] || 0) - amt;
  }
}

/**
 * Calculate all account balances cumulatively through `maxYear` (inclusive).
 */
export function calculateAllAccountBalances(
  transactions = [],
  startingBalances = {},
  maxYear = null
) {
  const balances = {
    Checking: parseFloat(startingBalances?.Checking || 0) || 0,
    "Prepaid Card": parseFloat(startingBalances?.["Prepaid Card"] || 0) || 0,
    "Gift Card": parseFloat(startingBalances?.["Gift Card"] || 0) || 0,
    "Cash Envelopes": parseFloat(startingBalances?.["Cash Envelopes"] || 0) || 0,
    "Cash Wallet": parseFloat(startingBalances?.["Cash Wallet"] || 0) || 0,
    "Physical Cash": parseFloat(startingBalances?.["Physical Cash"] || 0) || 0,
    "Savings Pool": parseFloat(startingBalances?.["Savings Pool"] || 0) || 0,
  };

  transactions.forEach((tx) => {
    if (!tx?.date) return;
    if (maxYear && parseLocalDate(tx.date).getFullYear() > maxYear) return;
    applyTransactionToBalances(balances, tx);
  });

  return balances;
}

/**
 * Calculate a single account's balance cumulatively through `maxYear` (inclusive).
 */
export function calculateAccountBalance(
  transactions = [],
  accountName = "Checking",
  startingBalances = {},
  maxYear = null
) {
  const target = normalizeAccountName(accountName);
  const balances = calculateAllAccountBalances(transactions, startingBalances, maxYear);
  return balances[target] || 0;
}

/**
 * Compute daily running checking balance points for `activeYear`, rolling over
 * all transactions from years prior to `activeYear`.
 */
export function calculateDailyRunningBalancePoints(
  transactions = [],
  startingBalances = {},
  activeYear
) {
  const yearFiltered = transactions.filter(
    (tx) => tx?.date && parseLocalDate(tx.date).getFullYear() === activeYear
  );
  if (yearFiltered.length === 0) return [];

  let runningBalance = parseFloat(startingBalances?.Checking || 0) || 0;

  transactions.forEach((tx) => {
    if (!tx?.date) return;
    const txYear = parseLocalDate(tx.date).getFullYear();
    if (txYear >= activeYear) return;

    const amt = parseFloat(tx.amount || 0);
    if (tx.type === "Transfer") {
      if (normalizeAccountName(tx.toAccount) === "Checking") runningBalance += amt;
      if (normalizeAccountName(tx.fromAccount) === "Checking") runningBalance -= amt;
    } else if (normalizeAccountName(tx.account || "Checking") === "Checking") {
      if (tx.type === "Income") runningBalance += amt;
      else runningBalance -= amt;
    }
  });

  const dayMap = {};
  yearFiltered.forEach((tx) => {
    const key = tx.date.slice(0, 10);
    const amt = parseFloat(tx.amount || 0);
    let delta = 0;

    if (tx.type === "Transfer") {
      if (normalizeAccountName(tx.toAccount) === "Checking") delta += amt;
      if (normalizeAccountName(tx.fromAccount) === "Checking") delta -= amt;
    } else if (normalizeAccountName(tx.account || "Checking") === "Checking") {
      if (tx.type === "Income") delta += amt;
      else delta -= amt;
    }

    if (delta !== 0) {
      dayMap[key] = (dayMap[key] || 0) + delta;
    }
  });

  return Object.keys(dayMap)
    .sort()
    .map((day) => {
      runningBalance += dayMap[day];
      return {
        day: day.slice(5),
        balance: Math.round(runningBalance * 100) / 100,
      };
    });
}

/**
 * Filter unpaid non-income obligations for `activeYear`, keeping both overdue
 * and upcoming bills sorted chronologically by `dueDate`.
 */
export function getUnpaidObligations(upcomingPayments = [], activeYear) {
  return upcomingPayments
    .filter((p) => {
      if (!p || p.paid || p.isIncome || !p.dueDate) return false;
      return activeYear ? parseLocalDate(p.dueDate).getFullYear() === activeYear : true;
    })
    .sort((a, b) => parseLocalDate(a.dueDate) - parseLocalDate(b.dueDate));
}
