import { useMemo, useState } from "react";
import { useApp } from "../context/useApp.js";
import ImportReconcilePanel from "./ImportReconcilePanel.jsx";
import {
  buildBackupPayload,
  buildExportFilename,
  filterTransactionsByYear,
  summarizeTransactions,
  transactionsToCsv,
  triggerFileDownload,
} from "../utils/exportUtils.js";

export default function DataBackupTab({
  transactions = [],
  goals = [],
  upcomingPayments = [],
  categories = {},
  creditCards = [],
  budgetLimits = {},
  startingBalances = {},
  isDemoMode = false,
  categoryRules = [],
  onUpdateCategoryRules,
  onUpdateCategories,
  onUpdateStartingBalances,
  onBatchAddTransactions,
  onBatchUpdateTransactions,
}) {
  const { activeYear } = useApp();
  const [scope, setScope] = useState("all"); // "all" | "activeYear"
  const [lastExportNote, setLastExportNote] = useState("");

  const scopeYear = scope === "activeYear" ? activeYear : null;

  const scopedTransactions = useMemo(
    () => filterTransactionsByYear(transactions, scopeYear),
    [transactions, scopeYear]
  );

  const summary = useMemo(
    () => summarizeTransactions(scopedTransactions),
    [scopedTransactions]
  );

  const totalCategories = useMemo(
    () =>
      Object.values(categories).reduce(
        (sum, list) => sum + (Array.isArray(list) ? list.length : 0),
        0
      ),
    [categories]
  );

  const yearEntries = useMemo(
    () => Object.entries(summary.byYear).sort((a, b) => b[0].localeCompare(a[0])),
    [summary.byYear]
  );

  const typeEntries = useMemo(
    () => Object.entries(summary.byType).sort((a, b) => b[1] - a[1]),
    [summary.byType]
  );

  const handleDownloadJson = () => {
    const payload = buildBackupPayload({
      transactions,
      goals,
      upcomingPayments,
      categories,
      creditCards,
      budgetLimits,
      startingBalances,
      isDemoMode,
      scopeYear,
    });
    const filename = buildExportFilename("backup", "json", scopeYear);
    triggerFileDownload(
      JSON.stringify(payload, null, 2),
      filename,
      "application/json;charset=utf-8"
    );
    setLastExportNote(`Downloaded ${filename} (${payload.summary.totalCount} transactions)`);
  };

  const handleDownloadCsv = () => {
    const csv = transactionsToCsv(transactions, scopeYear);
    const filename = buildExportFilename("transactions", "csv", scopeYear);
    triggerFileDownload(csv, filename, "text/csv;charset=utf-8");
    setLastExportNote(`Downloaded ${filename} (${scopedTransactions.length} transactions)`);
  };

  const fmtMoney = (n) =>
    (parseFloat(n) || 0).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
      {/* Header */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          borderBottom: "1px dashed var(--color-paper-grid)",
          paddingBottom: "12px",
          flexWrap: "wrap",
          gap: "12px",
        }}
      >
        <div>
          <h3
            style={{
              fontFamily: "var(--font-accent)",
              fontSize: "13px",
              margin: 0,
              textTransform: "uppercase",
            }}
          >
            Data Backup & Export
          </h3>
          <p style={{ margin: "4px 0 0 0", fontSize: "11px", color: "rgba(32,30,28,0.65)" }}>
            Download a snapshot of your {isDemoMode ? "demo session" : "live Firebase ledger"} as JSON or CSV for backups, spreadsheets, and bank reconciliation.
          </p>
        </div>
        <span
          className={`stamp ${isDemoMode ? "stamp-red" : "stamp-green"}`}
          style={{ fontSize: "8px", transform: "rotate(2deg)" }}
        >
          {isDemoMode ? "DEMO DATA" : "LIVE FIREBASE"}
        </span>
      </div>

      {/* Scope Toggle */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: "12px",
        }}
      >
        <div className="segmented-control" style={{ maxWidth: "360px", width: "100%" }}>
          <button
            type="button"
            className={`segmented-tab ${scope === "all" ? "active" : ""}`}
            onClick={() => setScope("all")}
          >
            All Years ({transactions.length})
          </button>
          <button
            type="button"
            className={`segmented-tab ${scope === "activeYear" ? "active" : ""}`}
            onClick={() => setScope("activeYear")}
          >
            {activeYear} Only
          </button>
        </div>

        <span
          style={{
            fontFamily: "var(--font-ledger)",
            fontSize: "11px",
            color: "rgba(32,30,28,0.65)",
          }}
        >
          Range:{" "}
          <strong>
            {summary.earliestDate && summary.latestDate
              ? `${summary.earliestDate} → ${summary.latestDate}`
              : "No dated transactions"}
          </strong>
        </span>
      </div>

      {/* Snapshot Summary Cards */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(155px, 1fr))",
          gap: "12px",
        }}
      >
        <div
          style={{
            padding: "12px 14px",
            border: "1px solid var(--color-paper-grid)",
            borderRadius: "6px",
            backgroundColor: "var(--color-paper-light)",
          }}
        >
          <div style={{ fontSize: "10px", textTransform: "uppercase", opacity: 0.6, fontWeight: "bold" }}>
            Transactions
          </div>
          <div
            style={{
              fontFamily: "var(--font-ledger)",
              fontSize: "20px",
              fontWeight: "bold",
              marginTop: "4px",
            }}
          >
            {summary.totalCount}
          </div>
        </div>

        <div
          style={{
            padding: "12px 14px",
            border: "1px solid var(--color-paper-grid)",
            borderRadius: "6px",
            backgroundColor: "var(--color-paper-light)",
          }}
        >
          <div style={{ fontSize: "10px", textTransform: "uppercase", opacity: 0.6, fontWeight: "bold" }}>
            Uncategorized
          </div>
          <div
            style={{
              fontFamily: "var(--font-ledger)",
              fontSize: "20px",
              fontWeight: "bold",
              marginTop: "4px",
              color: summary.uncategorizedCount > 0 ? "var(--color-stamp-red)" : "var(--color-stamp-green)",
            }}
          >
            {summary.uncategorizedCount}
          </div>
          {summary.uncategorizedCount > 0 && (
            <div style={{ fontFamily: "var(--font-ledger)", fontSize: "10px", opacity: 0.7 }}>
              ${fmtMoney(summary.uncategorizedTotal)} total
            </div>
          )}
        </div>

        <div
          style={{
            padding: "12px 14px",
            border: "1px solid var(--color-paper-grid)",
            borderRadius: "6px",
            backgroundColor: "var(--color-paper-light)",
          }}
        >
          <div style={{ fontSize: "10px", textTransform: "uppercase", opacity: 0.6, fontWeight: "bold" }}>
            Categories
          </div>
          <div
            style={{
              fontFamily: "var(--font-ledger)",
              fontSize: "20px",
              fontWeight: "bold",
              marginTop: "4px",
            }}
          >
            {totalCategories}
          </div>
        </div>

        <div
          style={{
            padding: "12px 14px",
            border: "1px solid var(--color-paper-grid)",
            borderRadius: "6px",
            backgroundColor: "var(--color-paper-light)",
          }}
        >
          <div style={{ fontSize: "10px", textTransform: "uppercase", opacity: 0.6, fontWeight: "bold" }}>
            Bills / Cards / Goals
          </div>
          <div
            style={{
              fontFamily: "var(--font-ledger)",
              fontSize: "20px",
              fontWeight: "bold",
              marginTop: "4px",
            }}
          >
            {upcomingPayments.length} / {creditCards.length} / {goals.length}
          </div>
        </div>
      </div>

      {/* Year & Type Distribution */}
      {summary.totalCount > 0 && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
            gap: "12px",
          }}
        >
          <div
            style={{
              padding: "12px 14px",
              border: "1px dashed var(--color-paper-edge)",
              borderRadius: "6px",
              backgroundColor: "rgba(235, 220, 185, 0.2)",
            }}
          >
            <div style={{ fontSize: "10px", textTransform: "uppercase", fontWeight: "bold", opacity: 0.7, marginBottom: "6px" }}>
              Entries by Year
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
              {yearEntries.map(([year, count]) => (
                <span
                  key={year}
                  style={{
                    fontFamily: "var(--font-ledger)",
                    fontSize: "11px",
                    padding: "3px 8px",
                    borderRadius: "4px",
                    border: "1px solid var(--color-paper-grid)",
                    backgroundColor: "var(--color-paper-light)",
                  }}
                >
                  {year}: <strong>{count}</strong>
                </span>
              ))}
            </div>
          </div>

          <div
            style={{
              padding: "12px 14px",
              border: "1px dashed var(--color-paper-edge)",
              borderRadius: "6px",
              backgroundColor: "rgba(235, 220, 185, 0.2)",
            }}
          >
            <div style={{ fontSize: "10px", textTransform: "uppercase", fontWeight: "bold", opacity: 0.7, marginBottom: "6px" }}>
              Entries by Type
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
              {typeEntries.map(([type, count]) => (
                <span
                  key={type}
                  style={{
                    fontFamily: "var(--font-ledger)",
                    fontSize: "11px",
                    padding: "3px 8px",
                    borderRadius: "4px",
                    border: "1px solid var(--color-paper-grid)",
                    backgroundColor: "var(--color-paper-light)",
                  }}
                >
                  {type}: <strong>{count}</strong>
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Export Action Cards */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
          gap: "14px",
        }}
      >
        <div
          style={{
            padding: "16px",
            border: "1.5px solid var(--color-ink-dark)",
            borderRadius: "6px",
            backgroundColor: "var(--color-paper-light)",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            gap: "12px",
          }}
        >
          <div>
            <h4 style={{ margin: "0 0 6px 0", fontFamily: "var(--font-accent)", fontSize: "12px", textTransform: "uppercase" }}>
              Full Backup (.JSON)
            </h4>
            <p style={{ margin: 0, fontSize: "11.5px", lineHeight: "1.45", color: "rgba(32,30,28,0.75)" }}>
              Includes transactions, custom categories, credit cards, budget limits, starting balances, scheduled bills, and savings goals.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDownloadJson}
            style={{
              padding: "10px 14px",
              fontFamily: "var(--font-accent)",
              fontSize: "11px",
              fontWeight: "bold",
              textTransform: "uppercase",
              letterSpacing: "0.5px",
              color: "var(--color-paper-light)",
              backgroundColor: "var(--color-ink-dark)",
              border: "none",
              borderRadius: "4px",
              cursor: "pointer",
            }}
          >
            Download Full Backup (.json)
          </button>
        </div>

        <div
          style={{
            padding: "16px",
            border: "1.5px solid var(--color-ink-dark)",
            borderRadius: "6px",
            backgroundColor: "var(--color-paper-light)",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            gap: "12px",
          }}
        >
          <div>
            <h4 style={{ margin: "0 0 6px 0", fontFamily: "var(--font-accent)", fontSize: "12px", textTransform: "uppercase" }}>
              Ledger Sheet (.CSV)
            </h4>
            <p style={{ margin: 0, fontSize: "11.5px", lineHeight: "1.45", color: "rgba(32,30,28,0.75)" }}>
              Exports transactions sorted newest-first for Excel, Google Sheets, or side-by-side comparison with bank CSV exports.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDownloadCsv}
            style={{
              padding: "10px 14px",
              fontFamily: "var(--font-accent)",
              fontSize: "11px",
              fontWeight: "bold",
              textTransform: "uppercase",
              letterSpacing: "0.5px",
              color: "var(--color-paper-light)",
              backgroundColor: "var(--color-ink-blue)",
              border: "none",
              borderRadius: "4px",
              cursor: "pointer",
            }}
          >
            Download Transactions (.csv)
          </button>
        </div>
      </div>

      <ImportReconcilePanel
        transactions={transactions}
        categories={categories}
        categoryRules={categoryRules}
        onBatchAddTransactions={onBatchAddTransactions}
        onBatchUpdateTransactions={onBatchUpdateTransactions}
        onUpdateCategories={onUpdateCategories}
        onUpdateCategoryRules={onUpdateCategoryRules}
        onUpdateStartingBalances={onUpdateStartingBalances}
        startingBalances={startingBalances}
      />

      {/* Confirmation Banner */}
      {lastExportNote && (
        <div
          role="status"
          style={{
            padding: "10px 14px",
            border: "1.5px dashed var(--color-stamp-green)",
            borderRadius: "4px",
            backgroundColor: "rgba(20, 83, 45, 0.06)",
            fontFamily: "var(--font-ledger)",
            fontSize: "11.5px",
            color: "var(--color-stamp-green)",
            fontWeight: "bold",
          }}
        >
          ✓ {lastExportNote}
        </div>
      )}
    </div>
  );
}
