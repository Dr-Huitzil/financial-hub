import { parseLocalDate, formatLocalISODate } from "./dateUtils.js";

/**
 * Filter transactions by calendar year, or return all when `year` is null/undefined.
 */
export function filterTransactionsByYear(transactions = [], year = null) {
  if (!year) return [...transactions];
  return transactions.filter((tx) => {
    if (!tx?.date) return false;
    return parseLocalDate(tx.date).getFullYear() === year;
  });
}

/**
 * Sort transactions newest-first by local date, then by description ascending.
 */
function sortTransactionsDesc(transactions = []) {
  return [...transactions].sort((a, b) => {
    const dateA = a?.date ? parseLocalDate(a.date).getTime() : 0;
    const dateB = b?.date ? parseLocalDate(b.date).getTime() : 0;
    if (dateB !== dateA) return dateB - dateA;
    const descA = String(a?.description || a?.name || "").toLowerCase();
    const descB = String(b?.description || b?.name || "").toLowerCase();
    return descA.localeCompare(descB);
  });
}

/**
 * Compute lightweight snapshot statistics for the on-screen backup summary
 * and JSON backup header.
 */
export function summarizeTransactions(transactions = []) {
  const byYear = {};
  const byType = {};
  let earliestDate = null;
  let latestDate = null;
  let uncategorizedCount = 0;
  let uncategorizedTotal = 0;

  transactions.forEach((tx) => {
    const type = tx?.type || "Unknown";
    byType[type] = (byType[type] || 0) + 1;

    if (tx?.category === "Uncategorized") {
      uncategorizedCount += 1;
      uncategorizedTotal += Math.abs(parseFloat(tx?.amount || 0) || 0);
    }

    if (!tx?.date) return;
    const d = parseLocalDate(tx.date);
    const iso = formatLocalISODate(d);
    const year = String(d.getFullYear());
    byYear[year] = (byYear[year] || 0) + 1;

    if (!earliestDate || iso < earliestDate) earliestDate = iso;
    if (!latestDate || iso > latestDate) latestDate = iso;
  });

  return {
    totalCount: transactions.length,
    earliestDate,
    latestDate,
    uncategorizedCount,
    uncategorizedTotal: Math.round(uncategorizedTotal * 100) / 100,
    byYear,
    byType,
  };
}

/**
 * Build a versioned, non-destructive JSON backup payload containing transactions
 * and configuration collections.
 */
export function buildBackupPayload({
  transactions = [],
  goals = [],
  upcomingPayments = [],
  categories = {},
  creditCards = [],
  budgetLimits = {},
  startingBalances = {},
  isDemoMode = false,
  scopeYear = null,
  exportedAt = new Date().toISOString(),
}) {
  const filteredTransactions = sortTransactionsDesc(
    filterTransactionsByYear(transactions, scopeYear)
  );
  const filteredPayments = scopeYear
    ? upcomingPayments.filter((p) => {
        if (!p?.dueDate) return false;
        return parseLocalDate(p.dueDate).getFullYear() === scopeYear;
      })
    : [...upcomingPayments];

  const categoryCount = Object.values(categories).reduce(
    (sum, list) => sum + (Array.isArray(list) ? list.length : 0),
    0
  );

  return {
    schemaVersion: 1,
    app: "Cove Financial Hub",
    exportedAt,
    source: isDemoMode ? "demo" : "firebase",
    scopeYear: scopeYear || "all",
    summary: {
      ...summarizeTransactions(filteredTransactions),
      categoryCount,
      upcomingPaymentsCount: filteredPayments.length,
      savingsGoalsCount: goals.length,
      creditCardsCount: creditCards.length,
    },
    transactions: filteredTransactions,
    savingsGoals: [...goals],
    upcomingPayments: filteredPayments,
    settings: {
      categories: { ...categories },
      creditCards: [...creditCards],
      budgetLimits: { ...budgetLimits },
      startingBalances: { ...startingBalances },
    },
  };
}

/**
 * Escape a single field for RFC 4180 CSV output.
 */
export function escapeCsvField(value) {
  if (value === null || value === undefined) return "";
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

const CSV_HEADERS = [
  "Date",
  "Type",
  "Category",
  "Amount",
  "Account",
  "From Account",
  "To Account",
  "Description",
  "Person",
  "Paid",
  "ID",
];

/**
 * Serialize ledger transactions to RFC 4180 CSV sorted newest-first.
 */
export function transactionsToCsv(transactions = [], scopeYear = null) {
  const sorted = sortTransactionsDesc(filterTransactionsByYear(transactions, scopeYear));
  const lines = [CSV_HEADERS.map(escapeCsvField).join(",")];

  sorted.forEach((tx) => {
    const rawAmount = parseFloat(tx?.amount);
    const amountStr = Number.isFinite(rawAmount) ? rawAmount.toFixed(2) : "";
    const row = [
      tx?.date || "",
      tx?.type || "",
      tx?.category || "",
      amountStr,
      tx?.type === "Transfer" ? "" : (tx?.account || "Checking"),
      tx?.fromAccount || "",
      tx?.toAccount || "",
      tx?.description || tx?.name || "",
      tx?.person || "",
      tx?.paid === undefined ? "" : String(Boolean(tx.paid)),
      tx?.id || "",
    ];
    lines.push(row.map(escapeCsvField).join(","));
  });

  return lines.join("\n");
}

/**
 * Build a dated export filename.
 */
export function buildExportFilename(kind, ext, scopeYear = null, date = new Date()) {
  const scopeLabel = scopeYear ? String(scopeYear) : "all";
  const dateStamp = formatLocalISODate(date);
  return `cove-${kind}-${scopeLabel}-${dateStamp}.${ext}`;
}

/**
 * Trigger a client-side file download in the browser.
 */
export function triggerFileDownload(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
