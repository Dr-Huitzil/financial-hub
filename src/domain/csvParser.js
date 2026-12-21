import { formatLocalISODate } from "../utils/dateUtils.js";

/**
 * Parse RFC 4180 CSV text into an array of string arrays.
 * Handles quoted fields, escaped quotes (""), CRLF/LF, and blank lines.
 */
export function parseCsv(text = "") {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  const input = String(text).replace(/^\uFEFF/, "");

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    const next = input[i + 1];

    if (inQuotes) {
      if (ch === '"') {
        if (next === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\r" && next === "\n") {
      row.push(field);
      if (row.some((c) => c.trim() !== "")) rows.push(row);
      row = [];
      field = "";
      i += 1;
    } else if (ch === "\n" || ch === "\r") {
      row.push(field);
      if (row.some((c) => c.trim() !== "")) rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }

  if (field !== "" || row.length > 0) {
    row.push(field);
    if (row.some((c) => c.trim() !== "")) rows.push(row);
  }

  return rows;
}

/**
 * Detect CSV source format from header row.
 */
export function detectCsvFormat(headers = []) {
  const norm = headers.map((h) => h.trim().toLowerCase());
  if (
    norm.includes("details") &&
    norm.includes("posting date") &&
    norm.includes("description") &&
    norm.includes("amount")
  ) {
    return "chase_checking";
  }
  if (
    norm.includes("transaction date") &&
    norm.includes("post date") &&
    norm.includes("description") &&
    norm.includes("amount")
  ) {
    return "chase_card";
  }
  if (
    norm.includes("date") &&
    norm.includes("type") &&
    norm.includes("category") &&
    norm.includes("amount") &&
    norm.includes("description")
  ) {
    return "cove_export";
  }
  return "unknown";
}

/**
 * Convert MM/DD/YYYY (or YYYY-MM-DD) into YYYY-MM-DD without UTC drift.
 */
export function normalizeDateToISO(raw = "") {
  const str = String(raw).trim();
  if (!str) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;

  const mdy = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (mdy) {
    const [, m, d, y] = mdy;
    return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }
  return str;
}

/**
 * Extract actual purchase date (MM/DD) embedded in Chase descriptions, handling
 * December-to-January year rollover cleanly.
 */
export function extractPurchaseDate(rawDesc = "", postingIso = "") {
  if (!postingIso || !/^\d{4}-\d{2}-\d{2}$/.test(postingIso)) return postingIso;
  const [postYearStr, postMonthStr] = postingIso.split("-");
  const postYear = parseInt(postYearStr, 10);
  const postMonth = parseInt(postMonthStr, 10);

  const desc = String(rawDesc).trim();

  // Case 1: ATM WITHDRAWAL ... 11/18502 EL CA (MM/DD immediately followed by digits)
  let match = desc.match(/ATM\s+(?:WITHDRAWAL|CASH DEPOSIT|CHECK DEPOSIT)\s+(?:\d+\s+)?(\d{2})\/(\d{2})/i);
  // Case 2: Trailing MM/DD at end of description
  if (!match) match = desc.match(/\s(\d{2})\/(\d{2})\s*$/);
  // Case 3: "Payment to Chase card ending in 6148 08/03"
  if (!match) match = desc.match(/ending\s+in\s+\d{4}\s+(\d{2})\/(\d{2})\s*$/i);

  if (!match) return postingIso;
  const month = parseInt(match[1], 10);
  const day = parseInt(match[2], 10);
  if (month < 1 || month > 12 || day < 1 || day > 31) return postingIso;

  let year = postYear;
  if (postMonth === 1 && month === 12) year -= 1;
  else if (postMonth === 12 && month === 1) year += 1;

  const candidate = new Date(year, month - 1, day);
  if (candidate.getMonth() !== month - 1 || candidate.getDate() !== day) {
    return postingIso;
  }
  return formatLocalISODate(candidate);
}

/**
 * Extract unique card/account suffix from payment descriptors.
 */
export function extractCardSuffix(rawDesc = "") {
  const desc = String(rawDesc);

  const chaseCard = desc.match(/Payment\s+to\s+Chase\s+card\s+ending\s+in\s+(\d{4})/i);
  if (chaseCard) return chaseCard[1];

  const creditOne = desc.match(/Credit\s+One\s+Bank\s+Payment\s+(\d{6,10})/i);
  if (creditOne) return creditOne[1];

  const discover = desc.match(/DISCOVER\s+E-PAYMENT\s+(\d{4})/i);
  if (discover) return discover[1];

  return null;
}

/**
 * Produce a clean, human-readable merchant/display description from a raw Chase
 * string while NEVER collapsing valid merchant names into "Transaction".
 */
export function cleanChaseDescription(rawDesc = "") {
  const raw = String(rawDesc).replace(/\s+/g, " ").trim();
  if (!raw) return "Unknown Transaction";

  const chaseCard = raw.match(/Payment\s+to\s+Chase\s+card\s+ending\s+in\s+(\d{4})/i);
  if (chaseCard) return `Chase Card Payment (...${chaseCard[1]})`;

  const creditOne = raw.match(/Credit\s+One\s+Bank\s+Payment\s+(\d+)/i);
  if (creditOne) return `Credit One Payment (...${creditOne[1].slice(-4)})`;

  if (/^ATM\s+WITHDRAWAL\b/i.test(raw)) return "ATM Withdrawal";
  if (/^ATM\s+CASH\s+DEPOSIT\b/i.test(raw)) return "ATM Cash Deposit";
  if (/^ATM\s+CHECK\s+DEPOSIT\b/i.test(raw)) return "ATM Check Deposit";
  if (/^CHASE\s+CREDIT\s+CRD\s+AUTOPAY\b/i.test(raw)) return "Chase Credit Card Autopay";
  if (/^CLINICA\s+DE\s+SALUD\s+PAYROLL\b/i.test(raw)) return "Clinica De Salud Payroll";
  if (/^ROBERT\s+HALF\s+INC\.\s+PAYROLL\b/i.test(raw)) return "Robert Half Payroll";
  if (/^PGANDE\b/i.test(raw)) return "PG&E";
  if (/^ATT\*BILL\s+PAYMENT\b/i.test(raw)) return "AT&T Bill Payment";
  if (/^DISCOVER\s+CAP\s+ONE\b/i.test(raw)) return "Discover / Capital One Payment";
  if (/^DISCOVER\s+E-PAYMENT\b/i.test(raw)) return "Discover Payment";
  if (/^CAPITAL\s+ONE\b/i.test(raw)) return "Capital One Payment";
  if (/^Online\s+Transfer\b.*Fidelity/i.test(raw)) return "Transfer to Fidelity";
  if (/^DEXCOM\s+INC/i.test(raw)) return "Dexcom";
  if (/^HELP\.HBOMAX\.COM/i.test(raw)) return "HBO Max";
  if (/^GOOGLE\s+\*(?:Workspace_mi|GSUITE_mindm)/i.test(raw)) return "Google Workspace (Mind Melt)";
  if (/^GOOGLE\s+\*YouTubePremi/i.test(raw)) return "YouTube Premium";
  if (/^GOOGLE\s+\*Google\s+One/i.test(raw)) return "Google One";
  if (/^KIKOFFINC\*/i.test(raw)) return "KikOff Subscription";
  if (/^KIKOFF\s+LENDING/i.test(raw)) return "KikOff Lending";
  if (/^ASPIRE\s+GENERAL\s+INS/i.test(raw)) return "Aspire General Insurance";
  if (/^Streets2Schools/i.test(raw)) return "Streets2Schools";
  if (/^UPSTART\s+NETWORK/i.test(raw)) return "Upstart Loan Payment";
  if (/^LTCC\s+REFUND/i.test(raw)) return "LTCC Refund";
  if (/^CSUMB\s+REFUND/i.test(raw)) return "CSUMB Refund";
  if (/^IRS\s+TREAS\s+310\s+TAX\s+REF/i.test(raw)) return "IRS Tax Refund";
  if (/^FRANCHISE\s+TAX\s+BD/i.test(raw)) return "CA State Tax Refund";

  const zelleTo = raw.match(/^Zelle\s+payment\s+to\s+(.+?)\s+(?:[A-Z0-9]{10,})$/i);
  if (zelleTo) return `Zelle to ${zelleTo[1].trim()}`;

  const zelleFrom = raw.match(/^Zelle\s+payment\s+from\s+(.+?)\s+(?:[A-Z0-9]{10,})$/i);
  if (zelleFrom) return `Zelle from ${zelleFrom[1].trim()}`;

  // Strip trailing MM/DD, state codes, phone numbers, and store trace codes
  let cleaned = raw
    .replace(/\s+\d{2}\/\d{2}\s*$/, "")
    .replace(/\s+\d{6}\s*$/, "")
    .replace(/\s+\b\d{3}-\d{3}-\d{4}\b/g, "")
    .replace(/\s+\b(?:CA|NY|NV|TX|WI|TN|IL|WA|OR|MA|OH|CO|FL|AZ|DC|UT|SC|PA|MN|VA|QC|DE)\s*$/i, "")
    .replace(/\s+/g, " ")
    .trim();

  return cleaned || raw;
}

/**
 * Normalize a merchant description into a stable matching key so store variants
 * like "FOODSCO #0387" and "FOODSCO # 2443 DE LA R" share one key ("foodsco").
 */
export function buildMerchantKey(rawDesc = "") {
  const s = String(rawDesc).toLowerCase().replace(/\s+/g, " ").trim();
  if (!s) return "";

  if (/payment to chase card ending in (\d{4})/.test(s)) {
    return `chase-card-${s.match(/(\d{4})/)[1]}`;
  }
  if (/credit one bank payment (\d+)/.test(s)) {
    return `credit-one-${s.match(/payment (\d+)/)[1]}`;
  }
  if (/^chase credit crd autopay/.test(s)) return "chase-autopay";
  if (/^atm withdrawal/.test(s)) return "atm-withdrawal";
  if (/^atm cash deposit/.test(s)) return "atm-cash-deposit";
  if (/^atm check deposit/.test(s)) return "atm-check-deposit";
  if (/^912 fastrip|^fastrip/.test(s)) return "fastrip";
  if (/^foodsco/.test(s)) return "foodsco";
  if (/^la barata/.test(s)) return "la-barata";
  if (/^rancho san miguel/.test(s)) return "rancho-san-miguel";
  if (/^tienda la michoacana|^la michoacana/.test(s)) return "la-michoacana";
  if (/^safeway/.test(s)) return "safeway";
  if (/^vallarta/.test(s)) return "vallarta";
  if (/^wal-mart|^wm supercenter/.test(s)) return "walmart";
  if (/^target/.test(s)) return "target";
  if (/^chevron|^mora chevron/.test(s)) return "chevron";
  if (/^arco/.test(s)) return "arco";
  if (/^pilot/.test(s)) return "pilot";
  if (/^o'reilly/.test(s)) return "oreilly";
  if (/^autozone/.test(s)) return "autozone";
  if (/^rock auto/.test(s)) return "rock-auto";
  if (/^pick-n-pull/.test(s)) return "pick-n-pull";
  if (/^harbor freight/.test(s)) return "harbor-freight";
  if (/^the home depot|^home depot/.test(s)) return "home-depot";
  if (/^goodwill/.test(s)) return "goodwill";
  if (/^cvs\/pharm/.test(s)) return "cvs";
  if (/^starbucks/.test(s)) return "starbucks";
  if (/^mcdonald's/.test(s)) return "mcdonalds";
  if (/^carls jr/.test(s)) return "carls-jr";
  if (/^in-n-out/.test(s)) return "in-n-out";
  if (/^five guys/.test(s)) return "five-guys";
  if (/^denny's/.test(s)) return "dennys";
  if (/^little caesars/.test(s)) return "little-caesars";
  if (/^subway/.test(s)) return "subway";
  if (/^kb cafe/.test(s)) return "kb-cafe";
  if (/^peking express/.test(s)) return "peking-express";
  if (/^el tamalaso/.test(s)) return "el-tamalaso";
  if (/^el grullense|^tacos el grullense/.test(s)) return "el-grullense";
  if (/^tst\*mendozas|^mendoza's family/.test(s)) return "mendozas-games";
  if (/^tst\* whitey's/.test(s)) return "whiteys-classic";
  if (/^pgande|^pg&e/.test(s)) return "pge";
  if (/^att\*bill|^at&t/.test(s)) return "att";
  if (/^dexcom/.test(s)) return "dexcom";
  if (/^aspire general/.test(s)) return "aspire-insurance";
  if (/^google \*(?:workspace_mi|gsuite_mindm)/.test(s)) return "google-workspace";
  if (/^google \*youtubepremi/.test(s)) return "youtube-premium";
  if (/^google \*google one/.test(s)) return "google-one";
  if (/^google \*the battle/.test(s)) return "google-battle-cats";
  if (/^google \*egg inc/.test(s)) return "google-egg-inc";
  if (/^google \*(?:jp )?pokemon/.test(s)) return "google-pokemon";
  if (/^sqsp\* domain/.test(s)) return "squarespace-domain";
  if (/^porkbun/.test(s)) return "porkbun";
  if (/^kikoffinc\*/.test(s)) return "kikoff-sub";
  if (/^kikoff lending/.test(s)) return "kikoff-lending";
  if (/^kikoff\*/.test(s)) return "kikoff";
  if (/^streets2schools/.test(s)) return "streets2schools";
  if (/^zelle payment to jessica/.test(s)) return "zelle-to-jessica";
  if (/^zelle payment from jessica/.test(s)) return "zelle-from-jessica";
  if (/^clinica de salud payroll/.test(s)) return "clinica-payroll";
  if (/^robert half inc\. payroll/.test(s)) return "robert-half-payroll";
  if (/^discover cap one|^discover\s+e-payment/.test(s)) return "discover";
  if (/^capital one/.test(s)) return "capital-one";
  if (/^upstart network/.test(s)) return "upstart";
  if (/^help\.hbomax/.test(s)) return "hbo-max";
  if (/^ouraring/.test(s)) return "ouraring";
  if (/^pacheco water/.test(s)) return "pacheco-water";
  if (/^dollar general/.test(s)) return "dollar-general";
  if (/^dollar tree/.test(s)) return "dollar-tree";
  if (/^back market/.test(s)) return "back-market";
  if (/^petsmart/.test(s)) return "petsmart";
  if (/^lucky/.test(s)) return "lucky";
  if (/^emma's bakery/.test(s)) return "emmas-bakery";
  if (/^cocina 1932/.test(s)) return "cocina-1932";
  if (/^usps po/.test(s)) return "usps";
  if (/^salinas ace hardware|^soledad ace hardware|^ace hdwe/.test(s)) return "ace-hardware";

  return s
    .replace(/\s+\d{2}\/\d{2}\s*$/, "")
    .replace(/#\s*\d+/g, "")
    .replace(/\b\d{5,}\b/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

/**
 * Deterministic fingerprint for exact re-import deduplication.
 */
export function buildImportFingerprint({ postingDate, amount, sourceType, merchantKey, bankBalance }) {
  const amtStr = Number.isFinite(amount) ? amount.toFixed(2) : "0.00";
  const balStr = Number.isFinite(bankBalance) ? bankBalance.toFixed(2) : "";
  return `${postingDate}|${amtStr}|${sourceType || ""}|${merchantKey || ""}|${balStr}`;
}

/**
 * Parse a Chase checking CSV export into normalized transaction objects.
 */
export function parseChaseCheckingCsv(text = "") {
  const rows = parseCsv(text);
  if (rows.length < 2) return [];

  const headers = rows[0].map((h) => h.trim().toLowerCase());
  const idx = {
    details: headers.indexOf("details"),
    postingDate: headers.indexOf("posting date"),
    description: headers.indexOf("description"),
    amount: headers.indexOf("amount"),
    type: headers.indexOf("type"),
    balance: headers.indexOf("balance"),
  };

  if (idx.postingDate === -1 || idx.description === -1 || idx.amount === -1) {
    throw new Error("CSV does not match Chase Checking columns (Posting Date, Description, Amount).");
  }

  const results = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const details = (r[idx.details] || "").trim().toUpperCase();
    const postingDate = normalizeDateToISO(r[idx.postingDate] || "");
    const rawDescription = (r[idx.description] || "").trim();
    const signedAmount = parseFloat(r[idx.amount] || "0");
    if (!postingDate || !Number.isFinite(signedAmount)) continue;

    const sourceType = (r[idx.type] || "").trim().toUpperCase();
    const rawBal = idx.balance !== -1 ? parseFloat(r[idx.balance]) : NaN;
    const bankBalance = Number.isFinite(rawBal) ? rawBal : null;

    // Positive amount inside a DEBIT row = merchant refund/return!
    const isRefund = details === "DEBIT" && signedAmount > 0;
    const direction = isRefund ? "refund" : signedAmount >= 0 ? "in" : "out";
    const amount = Math.round(Math.abs(signedAmount) * 100) / 100;

    const purchaseDate = extractPurchaseDate(rawDescription, postingDate);
    const merchantKey = buildMerchantKey(rawDescription);
    const cardSuffix = extractCardSuffix(rawDescription);
    const description = cleanChaseDescription(rawDescription);
    const fingerprint = buildImportFingerprint({
      postingDate,
      amount: signedAmount,
      sourceType,
      merchantKey,
      bankBalance,
    });

    results.push({
      date: purchaseDate,
      postingDate,
      purchaseDate,
      amount,
      signedAmount: Math.round(signedAmount * 100) / 100,
      direction,
      isRefund,
      rawDescription,
      description,
      merchantKey,
      cardSuffix,
      sourceType,
      details,
      bankBalance,
      fingerprint,
      account: "Checking",
    });
  }

  return results;
}

/**
 * Parse a Cove ledger CSV export back into structured transaction records.
 */
export function parseCoveExportCsv(text = "") {
  const rows = parseCsv(text);
  if (rows.length < 2) return [];

  const headers = rows[0].map((h) => h.trim().toLowerCase());
  const col = (name) => headers.indexOf(name);

  const idxDate = col("date");
  const idxType = col("type");
  const idxCategory = col("category");
  const idxAmount = col("amount");
  const idxAccount = col("account");
  const idxFrom = col("from account");
  const idxTo = col("to account");
  const idxDesc = col("description");
  const idxPerson = col("person");
  const idxPaid = col("paid");
  const idxId = col("id");

  if (idxDate === -1 || idxAmount === -1 || idxDesc === -1) {
    throw new Error("CSV does not match Cove export columns (Date, Amount, Description).");
  }

  const results = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const date = normalizeDateToISO(r[idxDate] || "");
    const amount = parseFloat(r[idxAmount] || "0");
    if (!date || !Number.isFinite(amount)) continue;

    const paidRaw = idxPaid !== -1 ? (r[idxPaid] || "").trim().toLowerCase() : "";
    results.push({
      id: idxId !== -1 ? (r[idxId] || "").trim() : "",
      date,
      type: idxType !== -1 ? (r[idxType] || "Expense").trim() : "Expense",
      category: idxCategory !== -1 ? (r[idxCategory] || "Uncategorized").trim() : "Uncategorized",
      amount: Math.round(Math.abs(amount) * 100) / 100,
      account: idxAccount !== -1 ? (r[idxAccount] || "Checking").trim() || "Checking" : "Checking",
      fromAccount: idxFrom !== -1 ? (r[idxFrom] || "").trim() : "",
      toAccount: idxTo !== -1 ? (r[idxTo] || "").trim() : "",
      description: (r[idxDesc] || "").trim(),
      person: idxPerson !== -1 ? (r[idxPerson] || "").trim() : "",
      paid: paidRaw === "true" ? true : paidRaw === "false" ? false : undefined,
    });
  }

  return results;
}
