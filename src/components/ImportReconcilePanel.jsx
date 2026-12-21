import { useMemo, useState } from "react";
import { parseChaseCheckingCsv, parseCoveExportCsv } from "../domain/csvParser.js";
import { reconcileChaseImport } from "../domain/reconcileMerge.js";
import { RECOMMENDED_CATEGORIES } from "../domain/categorizationEngine.js";

export default function ImportReconcilePanel({
  transactions = [],
  categories = {},
  categoryRules = [],
  onBatchAddTransactions,
  onBatchUpdateTransactions,
  onUpdateCategories,
  onUpdateCategoryRules,
  onUpdateStartingBalances,
  startingBalances = {},
}) {
  const [chaseText, setChaseText] = useState("");
  const [coveSeedText, setCoveSeedText] = useState("");
  const [activeBucket, setActiveBucket] = useState("conflicts");
  const [selectedConflicts, setSelectedConflicts] = useState({});
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [isApplying, setIsApplying] = useState(false);

  // Quick rule builder (for Chase card suffixes, Credit One IDs, etc.)
  const [ruleLabel, setRuleLabel] = useState("");
  const [rulePattern, setRulePattern] = useState("");
  const [ruleType, setRuleType] = useState("Debt");
  const [ruleCategory, setRuleCategory] = useState("Amazon Chase");

  const parsedChase = useMemo(() => {
    if (!chaseText.trim()) return { rows: [], error: "" };
    try {
      const rows = parseChaseCheckingCsv(chaseText);
      return { rows, error: "" };
    } catch (err) {
      return { rows: [], error: err.message || "Could not parse Chase CSV." };
    }
  }, [chaseText]);

  const parsedCoveSeed = useMemo(() => {
    if (!coveSeedText.trim()) return { rows: [], error: "" };
    try {
      return { rows: parseCoveExportCsv(coveSeedText), error: "" };
    } catch (err) {
      return { rows: [], error: err.message || "Could not parse Cove CSV." };
    }
  }, [coveSeedText]);

  // Reconcile against live Firestore transactions (plus optional pasted Cove export if empty/testing)
  const effectiveExisting = useMemo(() => {
    if (transactions.length > 0) return transactions;
    return parsedCoveSeed.rows;
  }, [transactions, parsedCoveSeed.rows]);

  const preview = useMemo(() => {
    if (parsedChase.rows.length === 0) return null;
    return reconcileChaseImport({
      chaseRows: parsedChase.rows,
      existingTransactions: effectiveExisting,
      userRules: categoryRules,
    });
  }, [parsedChase.rows, effectiveExisting, categoryRules]);

  const isConflictChecked = (id) => selectedConflicts[id] !== false; // default checked

  const handleFileUpload = (e, setter) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setter(String(reader.result || ""));
      setStatusMessage("");
      setErrorMsg("");
    };
    reader.readAsText(file);
  };

  const handleApplyMerge = async () => {
    if (!preview || isApplying) return;
    setIsApplying(true);
    setErrorMsg("");
    setStatusMessage("");

    try {
      const rowsToAdd = [...preview.newAutoCategorized, ...preview.newNeedsReview].map((row) => {
        const clean = { ...row };
        delete clean.matchedRuleLabel;
        delete clean.needsReviewReason;
        return clean;
      });

      const updatesToApply = preview.conflicts
        .filter((c) => c.existingId && isConflictChecked(c.existingId))
        .map((c) => ({ id: c.existingId, patch: c.patch }));

      if (rowsToAdd.length > 0 && onBatchAddTransactions) {
        await onBatchAddTransactions(rowsToAdd);
      }
      if (updatesToApply.length > 0 && onBatchUpdateTransactions) {
        await onBatchUpdateTransactions(updatesToApply);
      }

      setStatusMessage(
        `Merged ${rowsToAdd.length} new rows and applied ${updatesToApply.length} conflict repairs. Your human notes were preserved.`
      );
      setChaseText("");
      setSelectedConflicts({});
    } catch (err) {
      setErrorMsg(err.message || "Merge failed. Please try again.");
    } finally {
      setIsApplying(false);
    }
  };

  const handleApplyRecommendedCategories = async () => {
    if (!onUpdateCategories) return;
    const merged = { ...categories };
    Object.entries(RECOMMENDED_CATEGORIES).forEach(([type, list]) => {
      const existing = Array.isArray(merged[type]) ? merged[type] : [];
      const set = new Set(existing);
      list.forEach((c) => set.add(c));
      merged[type] = Array.from(set);
    });
    await onUpdateCategories(merged);
    setStatusMessage("Added recommended categories (kept all your existing categories).");
  };

  const handleAddRule = async (e) => {
    e.preventDefault();
    if (!rulePattern.trim() || !ruleCategory.trim() || !onUpdateCategoryRules) return;
    const newRule = {
      id: `rule-${Date.now()}`,
      label: ruleLabel.trim() || rulePattern.trim(),
      pattern: rulePattern.trim(),
      matchType: "contains",
      direction: ruleType === "Income" ? "in" : "out",
      type: ruleType,
      category: ruleCategory.trim(),
      priority: 1,
    };
    await onUpdateCategoryRules([newRule, ...categoryRules]);
    setRuleLabel("");
    setRulePattern("");
    setStatusMessage(`Saved rule "${newRule.label}" → ${newRule.type}: ${newRule.category}`);
  };

  const handleDeleteRule = async (ruleId) => {
    if (!onUpdateCategoryRules) return;
    await onUpdateCategoryRules(categoryRules.filter((r) => r.id !== ruleId));
  };

  const handleSyncOpeningBalance = async () => {
    if (!preview || preview.stats.openingBalance === null || !onUpdateStartingBalances) return;
    await onUpdateStartingBalances({
      ...startingBalances,
      Checking: preview.stats.openingBalance,
    });
    setStatusMessage(
      `Updated Checking starting balance to $${preview.stats.openingBalance.toFixed(2)} (from Chase Balance column).`
    );
  };

  const fmt = (n) =>
    (parseFloat(n) || 0).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "18px", marginTop: "24px", borderTop: "2px dashed var(--color-paper-edge)", paddingTop: "20px" }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
        <div>
          <h3 style={{ fontFamily: "var(--font-accent)", fontSize: "13px", margin: 0, textTransform: "uppercase" }}>
            Smart Chase CSV Import & Merge
          </h3>
          <p style={{ margin: "4px 0 0 0", fontSize: "11px", color: "rgba(32,30,28,0.65)" }}>
            Deduplicates by fingerprint & fuzzy date/amount, keeps all your manual notes, surfaces conflicts explicitly, and applies word-boundary rules.
          </p>
        </div>
        <button
          type="button"
          onClick={handleApplyRecommendedCategories}
          style={{
            padding: "7px 12px",
            fontFamily: "var(--font-accent)",
            fontSize: "10px",
            fontWeight: "bold",
            textTransform: "uppercase",
            border: "1.5px solid var(--color-ink-blue)",
            backgroundColor: "transparent",
            color: "var(--color-ink-blue)",
            borderRadius: "4px",
            cursor: "pointer",
          }}
        >
          + Add Recommended Categories
        </button>
      </div>

      {/* Upload / Paste Chase CSV */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "14px" }}>
        <div style={{ padding: "12px", border: "1.5px dashed var(--color-paper-edge)", borderRadius: "6px", backgroundColor: "var(--color-paper-light)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
            <label style={{ fontSize: "11px", fontWeight: "bold", textTransform: "uppercase" }}>
              1. Chase Checking CSV
            </label>
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => handleFileUpload(e, setChaseText)}
              style={{ fontSize: "10px", maxWidth: "160px" }}
            />
          </div>
          <textarea
            value={chaseText}
            onChange={(e) => setChaseText(e.target.value)}
            placeholder="Paste Chase CSV rows here (Details,Posting Date,Description,Amount,Type,Balance...)"
            rows={4}
            style={{
              width: "100%",
              fontFamily: "var(--font-ledger)",
              fontSize: "10.5px",
              padding: "8px",
              border: "1px solid var(--color-paper-grid)",
              borderRadius: "4px",
              resize: "vertical",
              backgroundColor: "#fff",
              boxSizing: "border-box",
            }}
          />
          {parsedChase.error && (
            <div style={{ marginTop: "6px", fontSize: "11px", color: "var(--color-stamp-red)", fontWeight: "bold" }}>
              {parsedChase.error}
            </div>
          )}
        </div>

        {transactions.length === 0 && (
          <div style={{ padding: "12px", border: "1.5px dashed var(--color-paper-edge)", borderRadius: "6px", backgroundColor: "var(--color-paper-light)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
              <label style={{ fontSize: "11px", fontWeight: "bold", textTransform: "uppercase" }}>
                Optional: Cove Backup CSV
              </label>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => handleFileUpload(e, setCoveSeedText)}
                style={{ fontSize: "10px", maxWidth: "160px" }}
              />
            </div>
            <textarea
              value={coveSeedText}
              onChange={(e) => setCoveSeedText(e.target.value)}
              placeholder="Optional: paste Cove CSV to preview merge & conflict detection while ledger is empty"
              rows={4}
              style={{
                width: "100%",
                fontFamily: "var(--font-ledger)",
                fontSize: "10.5px",
                padding: "8px",
                border: "1px solid var(--color-paper-grid)",
                borderRadius: "4px",
                resize: "vertical",
                backgroundColor: "#fff",
                boxSizing: "border-box",
              }}
            />
          </div>
        )}
      </div>

      {/* Preview Summary & Buckets */}
      {preview && (
        <div style={{ display: "flex", flexDirection: "column", gap: "12px", border: "1.5px solid var(--color-ink-dark)", borderRadius: "6px", padding: "14px", backgroundColor: "rgba(253, 252, 247, 0.9)" }}>
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "10px" }}>
            <div style={{ fontFamily: "var(--font-ledger)", fontSize: "11px" }}>
              Parsed <strong>{preview.stats.totalChase}</strong> Chase rows
              {preview.stats.chaseRange && (
                <> ({preview.stats.chaseRange.start} → {preview.stats.chaseRange.end})</>
              )}
              {preview.stats.passThroughPairsCount > 0 && (
                <> · <strong>{preview.stats.passThroughPairsCount}</strong> net-zero Zelle pair(s)</>
              )}
            </div>
            {preview.stats.openingBalance !== null && (
              <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "11px", fontFamily: "var(--font-ledger)" }}>
                <span>
                  Chase opening: <strong>${fmt(preview.stats.openingBalance)}</strong> · Ending: <strong>${fmt(preview.stats.closingBalance)}</strong>
                </span>
                {onUpdateStartingBalances && (
                  <button
                    type="button"
                    onClick={handleSyncOpeningBalance}
                    style={{
                      fontSize: "9.5px",
                      padding: "3px 7px",
                      border: "1px solid var(--color-ink-blue)",
                      backgroundColor: "transparent",
                      color: "var(--color-ink-blue)",
                      borderRadius: "3px",
                      cursor: "pointer",
                      fontWeight: "bold",
                    }}
                  >
                    Use Opening
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Bucket Tabs */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
            {[
              { id: "conflicts", label: `Conflicts (${preview.stats.conflictsCount})` },
              { id: "newAuto", label: `New Auto (${preview.stats.newAutoCategorizedCount})` },
              { id: "newReview", label: `Needs Review (${preview.stats.newNeedsReviewCount})` },
              { id: "matched", label: `Matched (${preview.matchedNoConflict.length})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={`sub-tab-btn ${activeBucket === tab.id ? "active" : ""}`}
                onClick={() => setActiveBucket(tab.id)}
                style={{ marginBottom: 0, fontSize: "11px" }}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Bucket Table */}
          <div className="ledger-table-container" style={{ maxHeight: "290px", overflowY: "auto" }}>
            {activeBucket === "conflicts" && (
              <table className="ledger-table" style={{ fontSize: "11px" }}>
                <thead>
                  <tr>
                    <th style={{ width: "34px" }}>Fix</th>
                    <th>Date</th>
                    <th>Existing (Cove)</th>
                    <th>Proposed Fix</th>
                    <th>Reason</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.conflicts.length === 0 ? (
                    <tr><td colSpan={5} style={{ textAlign: "center", opacity: 0.6 }}>Zero conflicts found!</td></tr>
                  ) : (
                    preview.conflicts.map((c, idx) => (
                      <tr key={c.existingId || idx}>
                        <td>
                          <input
                            type="checkbox"
                            checked={c.existingId ? isConflictChecked(c.existingId) : false}
                            disabled={!c.existingId}
                            onChange={(e) =>
                              setSelectedConflicts((prev) => ({
                                ...prev,
                                [c.existingId]: e.target.checked,
                              }))
                            }
                          />
                        </td>
                        <td style={{ fontFamily: "var(--font-ledger)", whiteSpace: "nowrap" }}>{c.existing.date}</td>
                        <td>
                          <div><strong>{c.existing.description}</strong> (${fmt(c.existing.amount)})</div>
                          <div style={{ fontSize: "10px", opacity: 0.65 }}>{c.existing.type}: {c.existing.category}</div>
                        </td>
                        <td>
                          <div><strong>{c.patch.description || c.existing.description}</strong></div>
                          <div style={{ fontSize: "10px", color: "var(--color-stamp-green)" }}>
                            {c.patch.type || c.existing.type}: {c.patch.category || c.existing.category}
                          </div>
                        </td>
                        <td style={{ fontSize: "10px" }}>{c.reasons.join("; ")}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}

            {(activeBucket === "newAuto" || activeBucket === "newReview") && (
              <table className="ledger-table" style={{ fontSize: "11px" }}>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Description</th>
                    <th>Amount</th>
                    <th>Type / Category</th>
                    <th>Rule / Note</th>
                  </tr>
                </thead>
                <tbody>
                  {(activeBucket === "newAuto" ? preview.newAutoCategorized : preview.newNeedsReview).length === 0 ? (
                    <tr><td colSpan={5} style={{ textAlign: "center", opacity: 0.6 }}>No rows in this bucket.</td></tr>
                  ) : (
                    (activeBucket === "newAuto" ? preview.newAutoCategorized : preview.newNeedsReview).map((tx, idx) => (
                      <tr key={tx.fingerprint || idx}>
                        <td style={{ fontFamily: "var(--font-ledger)", whiteSpace: "nowrap" }}>{tx.date}</td>
                        <td>
                          <strong>{tx.description}</strong>
                          <div style={{ fontSize: "9.5px", opacity: 0.55 }}>{tx.rawDescription}</div>
                        </td>
                        <td style={{ fontFamily: "var(--font-ledger)", whiteSpace: "nowrap" }}>
                          {tx.direction === "in" || tx.direction === "refund" ? "+" : "−"}${fmt(tx.amount)}
                        </td>
                        <td>{tx.type}: <strong>{tx.category}</strong></td>
                        <td style={{ fontSize: "10px", opacity: 0.8 }}>{tx.matchedRuleLabel || tx.needsReviewReason || "—"}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}

            {activeBucket === "matched" && (
              <table className="ledger-table" style={{ fontSize: "11px" }}>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Kept Description</th>
                    <th>Amount</th>
                    <th>Category</th>
                    <th>Match</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.matchedNoConflict.slice(0, 120).map((m, idx) => (
                    <tr key={m.existingId || idx}>
                      <td style={{ fontFamily: "var(--font-ledger)", whiteSpace: "nowrap" }}>{m.existing.date}</td>
                      <td>
                        <strong>{m.existing.description}</strong>
                        {m.preservedNote && (
                          <span style={{ marginLeft: "6px", fontSize: "9px", color: "var(--color-ink-blue)", fontWeight: "bold" }}>
                            [note kept]
                          </span>
                        )}
                      </td>
                      <td style={{ fontFamily: "var(--font-ledger)" }}>${fmt(m.existing.amount)}</td>
                      <td>{m.existing.type}: {m.existing.category}</td>
                      <td style={{ fontSize: "10px", opacity: 0.65 }}>{m.matchKind}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
            <span style={{ fontSize: "11px", opacity: 0.7 }}>
              {preview.stats.exactDupes} exact dupes · {preview.stats.fuzzyMatched} fuzzy-matched (notes kept)
            </span>
            <button
              type="button"
              onClick={handleApplyMerge}
              disabled={isApplying || (preview.stats.newAutoCategorizedCount + preview.stats.newNeedsReviewCount + preview.stats.conflictsCount === 0)}
              style={{
                padding: "9px 16px",
                fontFamily: "var(--font-accent)",
                fontSize: "11px",
                fontWeight: "bold",
                textTransform: "uppercase",
                color: "var(--color-paper-light)",
                backgroundColor: "var(--color-stamp-green)",
                border: "none",
                borderRadius: "4px",
                cursor: isApplying ? "wait" : "pointer",
              }}
            >
              {isApplying
                ? "Merging..."
                : `Apply Merge (+${preview.stats.newAutoCategorizedCount + preview.stats.newNeedsReviewCount} new, ${preview.conflicts.filter((c) => c.existingId && isConflictChecked(c.existingId)).length} fixes)`}
            </button>
          </div>
        </div>
      )}

      {/* Custom Category Rules (Card endings, merchants, etc.) */}
      <div style={{ padding: "12px 14px", border: "1px solid var(--color-paper-grid)", borderRadius: "6px", backgroundColor: "rgba(235, 220, 185, 0.2)" }}>
        <h4 style={{ margin: "0 0 8px 0", fontFamily: "var(--font-accent)", fontSize: "11.5px", textTransform: "uppercase" }}>
          Custom Auto-Categorization Rules ({categoryRules.length})
        </h4>
        <p style={{ margin: "0 0 10px 0", fontSize: "10.5px", opacity: 0.7 }}>
          Example: match <code>ending in 6148</code> → Debt / <code>Amazon Chase</code>, or <code>48650374</code> → Debt / <code>Credit One 1</code>. Rules run before defaults.
        </p>

        <form onSubmit={handleAddRule} style={{ display: "grid", gridTemplateColumns: "1fr 1fr 110px 150px auto", gap: "8px", marginBottom: "10px", alignItems: "center" }}>
          <input
            type="text"
            placeholder="Label (e.g. Amazon Chase)"
            value={ruleLabel}
            onChange={(e) => setRuleLabel(e.target.value)}
            style={{ padding: "6px 8px", fontSize: "11px", border: "1px solid var(--color-paper-grid)", borderRadius: "4px", backgroundColor: "#fff" }}
          />
          <input
            type="text"
            placeholder="Match text (e.g. ending in 6148)"
            value={rulePattern}
            onChange={(e) => setRulePattern(e.target.value)}
            required
            style={{ padding: "6px 8px", fontSize: "11px", border: "1px solid var(--color-paper-grid)", borderRadius: "4px", backgroundColor: "#fff" }}
          />
          <select
            value={ruleType}
            onChange={(e) => {
              const next = e.target.value;
              setRuleType(next);
              const opts = categories[next] || RECOMMENDED_CATEGORIES[next] || [];
              if (opts.length > 0) setRuleCategory(opts[0]);
            }}
            style={{ padding: "6px", fontSize: "11px", border: "1px solid var(--color-paper-grid)", borderRadius: "4px", backgroundColor: "#fff" }}
          >
            <option value="Expense">Expense</option>
            <option value="Bill">Bill</option>
            <option value="Debt">Debt</option>
            <option value="Income">Income</option>
            <option value="Transfer">Transfer</option>
          </select>
          <select
            value={ruleCategory}
            onChange={(e) => setRuleCategory(e.target.value)}
            style={{ padding: "6px", fontSize: "11px", border: "1px solid var(--color-paper-grid)", borderRadius: "4px", backgroundColor: "#fff" }}
          >
            {(ruleType === "Transfer"
              ? ["Transfer", "Reimbursed / Net-Zero"]
              : categories[ruleType] || RECOMMENDED_CATEGORIES[ruleType] || []
            ).map((cat) => (
              <option key={cat} value={cat}>{cat}</option>
            ))}
          </select>
          <button
            type="submit"
            style={{
              padding: "6px 12px",
              fontSize: "10.5px",
              fontWeight: "bold",
              border: "none",
              borderRadius: "4px",
              backgroundColor: "var(--color-ink-dark)",
              color: "var(--color-paper-light)",
              cursor: "pointer",
            }}
          >
            Add
          </button>
        </form>

        {categoryRules.length > 0 && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
            {categoryRules.map((r) => (
              <span
                key={r.id}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  fontSize: "10.5px",
                  fontFamily: "var(--font-ledger)",
                  padding: "3px 8px",
                  borderRadius: "4px",
                  border: "1px solid var(--color-paper-edge)",
                  backgroundColor: "var(--color-paper-light)",
                }}
              >
                <span>
                  <strong>{r.label}</strong> ({r.pattern}) → {r.type}: {r.category}
                </span>
                <button
                  type="button"
                  onClick={() => handleDeleteRule(r.id)}
                  style={{ border: "none", background: "transparent", color: "var(--color-stamp-red)", cursor: "pointer", fontWeight: "bold" }}
                  title="Delete rule"
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Status / Errors */}
      {errorMsg && (
        <div role="alert" style={{ padding: "8px 12px", border: "1.5px dashed var(--color-stamp-red)", borderRadius: "4px", color: "var(--color-stamp-red)", fontSize: "11.5px", fontWeight: "bold" }}>
          {errorMsg}
        </div>
      )}
      {statusMessage && (
        <div role="status" style={{ padding: "8px 12px", border: "1.5px dashed var(--color-stamp-green)", borderRadius: "4px", color: "var(--color-stamp-green)", fontSize: "11.5px", fontWeight: "bold" }}>
          ✓ {statusMessage}
        </div>
      )}
    </div>
  );
}
