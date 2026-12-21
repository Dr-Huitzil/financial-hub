import { parseLocalDate } from "../utils/dateUtils.js";
import { categorizeTransaction } from "./categorizationEngine.js";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function dayDiff(isoA, isoB) {
  if (!isoA || !isoB) return Infinity;
  const a = parseLocalDate(isoA).getTime();
  const b = parseLocalDate(isoB).getTime();
  return Math.abs(Math.round((a - b) / MS_PER_DAY));
}

function getExistingDirection(tx) {
  if (tx?.direction) return tx.direction;
  if (tx?.type === "Income") {
    if (tx?.category === "Store Refund") return "refund";
    return "in";
  }
  return "out";
}

function isHumanNoteDescription(existingDesc = "", chaseCleanDesc = "") {
  const e = existingDesc.trim().toLowerCase();
  if (!e || e === "transaction" || e === "unknown transaction") return false;
  const c = chaseCleanDesc.trim().toLowerCase();
  if (e === c) return false;

  // Generic bank labels that aren't meaningful human notes
  const genericPatterns = [
    /^chase credit crd autopay/,
    /^credit one bank payment/,
    /^aspire general ins/,
    /^google \*(workspace_mi|gsuite_mindm|youtubepremi|google one|egg inc|jp pokemon|pokemon)/,
    /^sqsp\* domain/,
    /^porkbun\.com/,
    /^upstart network/,
    /^atm cash$/,
    /^foodsco$/,
    /^fastrip$/,
    /^la barata/,
    /^rancho san miguel/,
    /^la michoacana/,
    /^cvs\/pharm/,
    /^clinica de salud$/,
    /^capital one$/,
    /^discover$/,
    /^kikoff$/,
    /^at&t$/,
    /^pg&e$/,
  ];
  return !genericPatterns.some((re) => re.test(e));
}

/**
 * Detect known historical bugs from the previous importer so the user can
 * inspect and approve fixes cleanly while preserving human notes.
 */
function detectConflictForMatch(existing, chaseTx, suggested) {
  const reasons = [];
  const patch = {};
  const existingDesc = String(existing.description || "").trim();
  const rawLower = String(chaseTx.rawDescription || "").toLowerCase();

  const existingIsGenericTx = existingDesc.toLowerCase() === "transaction";
  const isWrongEmployer =
    /robert half/i.test(rawLower) && /clinica de salud/i.test(existingDesc);
  const isHumanNote = isHumanNoteDescription(existingDesc, chaseTx.description);

  // 1. Recover stripped "Transaction" descriptions or wrong employer label
  if (existingIsGenericTx) {
    reasons.push(`Lost description ("Transaction" → "${chaseTx.description}")`);
    patch.description = chaseTx.description;
  } else if (isWrongEmployer) {
    reasons.push(`Wrong employer ("Clinica De Salud" → "Robert Half Payroll")`);
    patch.description = "Robert Half Payroll";
  }

  // Always safe metadata enrichment
  patch.rawDescription = chaseTx.rawDescription;
  patch.merchantKey = chaseTx.merchantKey;
  patch.fingerprint = chaseTx.fingerprint;
  if (chaseTx.cardSuffix) patch.cardSuffix = chaseTx.cardSuffix;
  if (chaseTx.bankBalance !== null) patch.bankBalance = chaseTx.bankBalance;

  // 2. Classic substring bugs
  if (
    /google\s+\*the battle/i.test(rawLower) &&
    (existing.category === "WiFi" || existing.category === "WiFi (AT&T)" || /at&t/i.test(existingDesc))
  ) {
    reasons.push(`Substring bug: "The Battle Ca" matched AT&T WiFi`);
    patch.description = "Google *The Battle Cats";
    patch.type = suggested.type;
    patch.category = suggested.category;
  } else if (/back market/i.test(rawLower) && existing.category === "Groceries") {
    reasons.push(`Substring bug: "Back Market" matched Groceries`);
    patch.description = "Back Market";
    patch.type = suggested.type;
    patch.category = suggested.category;
  } else if (
    chaseTx.direction === "out" &&
    existing.category &&
    /paycheck/i.test(existing.category)
  ) {
    reasons.push(`Direction bug: DEBIT row labeled as "${existing.category}"`);
    patch.type = "Expense";
    patch.category = "Uncategorized";
  } else if (
    existing.category === "Uncategorized" &&
    suggested.category !== "Uncategorized"
  ) {
    reasons.push(`Can auto-categorize ("Uncategorized" → "${suggested.type}: ${suggested.category}")`);
    patch.type = suggested.type;
    patch.category = suggested.category;
    if (suggested.fromAccount) patch.fromAccount = suggested.fromAccount;
    if (suggested.toAccount) patch.toAccount = suggested.toAccount;
  }

  // Keep original description when user wrote a real note (unless a specific bug overrode it above)
  const keptHumanNote = isHumanNote && !patch.description;

  return {
    hasConflict: reasons.length > 0,
    reasons,
    patch,
    keptHumanNote,
    preservedNote: keptHumanNote ? existingDesc : null,
  };
}

/**
 * Find same-day equal-and-opposite Zelle pairs (e.g. -$300 to Gery Solis and
 * +$300 from Gerardo Solis) so they can be marked as net-zero transfers.
 */
export function detectPassThroughZellePairs(chaseRows = []) {
  const pairIds = new Set();
  const zelleOut = chaseRows.filter(
    (r) => r.direction === "out" && /zelle/i.test(r.rawDescription)
  );
  const zelleIn = chaseRows.filter(
    (r) => r.direction === "in" && /zelle/i.test(r.rawDescription)
  );

  for (const outRow of zelleOut) {
    const matchIn = zelleIn.find(
      (inRow) =>
        !pairIds.has(inRow.fingerprint) &&
        Math.abs(inRow.amount - outRow.amount) < 0.005 &&
        dayDiff(inRow.postingDate, outRow.postingDate) <= 1
    );
    if (matchIn) {
      pairIds.add(outRow.fingerprint);
      pairIds.add(matchIn.fingerprint);
    }
  }
  return pairIds;
}

/**
 * Compute opening checking balance prior to the earliest row in a Chase CSV
 * using Chase's exact running Balance column.
 */
export function deriveOpeningBalance(chaseRows = []) {
  const withBal = chaseRows
    .filter((r) => Number.isFinite(r.bankBalance) && r.postingDate)
    .sort((a, b) => a.postingDate.localeCompare(b.postingDate));
  if (withBal.length === 0) return null;

  // Chase CSV lists newest-first, so the last row for the earliest postingDate
  // is chronologically the very first transaction.
  const earliest = chaseRows
    .filter((r) => Number.isFinite(r.bankBalance) && r.postingDate === withBal[0].postingDate);
  const firstRow = earliest[earliest.length - 1];
  const opening = firstRow.bankBalance - firstRow.signedAmount;
  return Math.round(opening * 100) / 100;
}

/**
 * Reconcile an incoming Chase Checking CSV against existing Cove transactions.
 * Guarantees human notes are kept, never silently overwrites existing entries,
 * and surfaces every conflict transparently.
 */
export function reconcileChaseImport({
  chaseRows = [],
  existingTransactions = [],
  userRules = [],
}) {
  const usedExistingIds = new Set();
  const exactByFingerprint = new Map();
  existingTransactions.forEach((tx) => {
    if (tx?.fingerprint) exactByFingerprint.set(tx.fingerprint, tx);
  });

  const passThroughPairs = detectPassThroughZellePairs(chaseRows);

  const newAutoCategorized = [];
  const newNeedsReview = [];
  const conflicts = [];
  const matchedNoConflict = [];
  let exactDupes = 0;
  let fuzzyMatched = 0;

  for (const chaseTx of chaseRows) {
    // 1. Exact fingerprint match
    let matched = exactByFingerprint.get(chaseTx.fingerprint);
    let matchKind = matched ? "exact" : null;

    // 2. Fuzzy match: exact amount + same direction + within 3 days
    if (!matched) {
      matched = existingTransactions.find((tx) => {
        if (!tx || usedExistingIds.has(tx.id || tx)) return false;
        const txAmt = Math.round(Math.abs(parseFloat(tx.amount || 0)) * 100) / 100;
        if (Math.abs(txAmt - chaseTx.amount) > 0.005) return false;

        const txDir = getExistingDirection(tx);
        const dirMatch =
          txDir === chaseTx.direction ||
          (chaseTx.direction === "refund" && txDir === "in");
        if (!dirMatch) return false;

        const dPurchase = dayDiff(tx.date, chaseTx.purchaseDate);
        const dPosting = dayDiff(tx.date, chaseTx.postingDate);
        return Math.min(dPurchase, dPosting) <= 3;
      });
      if (matched) matchKind = "fuzzy";
    }

    const suggested = categorizeTransaction(chaseTx, userRules, true);
    const isPassThrough = passThroughPairs.has(chaseTx.fingerprint);

    if (matched) {
      usedExistingIds.add(matched.id || matched);
      if (matchKind === "exact") exactDupes += 1;
      else fuzzyMatched += 1;

      const conflictInfo = detectConflictForMatch(matched, chaseTx, suggested);
      if (conflictInfo.hasConflict) {
        conflicts.push({
          existingId: matched.id,
          matchKind,
          existing: matched,
          chaseTx,
          suggested,
          ...conflictInfo,
        });
      } else {
        matchedNoConflict.push({
          existingId: matched.id,
          matchKind,
          existing: matched,
          chaseTx,
          preservedNote: conflictInfo.preservedNote,
        });
      }
      continue;
    }

    // New row not yet in Cove
    const prepared = {
      date: chaseTx.date,
      postingDate: chaseTx.postingDate,
      purchaseDate: chaseTx.purchaseDate,
      type: isPassThrough ? "Transfer" : suggested.type,
      category: isPassThrough ? "Reimbursed / Net-Zero" : suggested.category,
      amount: chaseTx.amount,
      direction: chaseTx.direction,
      isRefund: chaseTx.isRefund,
      account: "Checking",
      ...(suggested.fromAccount ? { fromAccount: suggested.fromAccount } : {}),
      ...(suggested.toAccount ? { toAccount: suggested.toAccount } : {}),
      description: suggested.description,
      rawDescription: chaseTx.rawDescription,
      merchantKey: chaseTx.merchantKey,
      ...(chaseTx.cardSuffix ? { cardSuffix: chaseTx.cardSuffix } : {}),
      sourceType: chaseTx.sourceType,
      ...(chaseTx.bankBalance !== null ? { bankBalance: chaseTx.bankBalance } : {}),
      fingerprint: chaseTx.fingerprint,
      paid: true,
      person: "Ivan",
      matchedRuleLabel: isPassThrough
        ? "Pass-through Zelle pair (same-day net $0)"
        : suggested.matchedRuleLabel,
      needsReviewReason: isPassThrough ? null : suggested.needsReviewReason,
    };

    if (!isPassThrough && suggested.needsReview) {
      newNeedsReview.push(prepared);
    } else {
      newAutoCategorized.push(prepared);
    }
  }

  // Ending balance from the latest postingDate (first occurrence wins when Chase lists newest-first)
  const balRows = chaseRows.filter((r) => Number.isFinite(r.bankBalance) && r.postingDate);
  let closingBalance = null;
  if (balRows.length > 0) {
    const maxDate = balRows.reduce((max, r) => (r.postingDate > max ? r.postingDate : max), balRows[0].postingDate);
    closingBalance = balRows.find((r) => r.postingDate === maxDate).bankBalance;
  }
  const openingBalance = deriveOpeningBalance(chaseRows);

  const dates = chaseRows.map((r) => r.postingDate).filter(Boolean).sort();

  return {
    newAutoCategorized,
    newNeedsReview,
    conflicts,
    matchedNoConflict,
    stats: {
      totalChase: chaseRows.length,
      chaseRange: dates.length > 0 ? { start: dates[0], end: dates[dates.length - 1] } : null,
      exactDupes,
      fuzzyMatched,
      newAutoCategorizedCount: newAutoCategorized.length,
      newNeedsReviewCount: newNeedsReview.length,
      conflictsCount: conflicts.length,
      passThroughPairsCount: Math.floor(passThroughPairs.size / 2),
      openingBalance,
      closingBalance,
    },
  };
}
