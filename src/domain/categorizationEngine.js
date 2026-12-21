/**
 * Recommended clean category structure tailored to real spending patterns.
 * Keeps `Jessica` clearly labeled for girlfriend transfers, dates, food, and coffee.
 */
export const RECOMMENDED_CATEGORIES = {
  Income: [
    "Paycheck",
    "Overtime / On Call",
    "Mileage",
    "School Refund",
    "Tax Refund",
    "Store Refund",
    "Side Hustle",
    "Repayment",
    "Cash Deposit",
    "Unemployment",
  ],
  Bill: [
    "Rent",
    "Electricity (PG&E)",
    "WiFi (AT&T)",
    "Phone (Cricket)",
    "Auto Insurance",
    "Health / Medical",
    "Subscriptions & Tech",
    "Mind Melt",
    "Websites",
    "KikOff",
    "Prison / Classes",
  ],
  Expense: [
    "Groceries",
    "Fast Food",
    "Restaurant",
    "Snacks & Coffee",
    "Fuel",
    "Car Maintenance",
    "Home & Hardware",
    "Health & Personal Care",
    "Thrifting & Clothing",
    "Hobbies & Games",
    "Pets",
    "School & Career",
    "Travel & Transit",
    "Electronics",
    "Gifts",
    "Jessica",
    "Spiritual",
    "Cash",
  ],
  Debt: [
    "Discover It",
    "Amazon Chase",
    "Freedom Chase",
    "Sapphire Chase",
    "Capital One 1",
    "Capital One 2",
    "Credit One 1",
    "Credit One 2",
    "Personal Loans",
  ],
};

/**
 * Starter word-boundary, direction-aware, amount-aware rules.
 * User-defined rules always run BEFORE these defaults.
 */
export const DEFAULT_CATEGORY_RULES = [
  // --- Refunds (positive amount on a DEBIT row) ---
  {
    id: "default-refund",
    label: "Store / Card Refunds",
    pattern: ".*",
    matchType: "regex",
    direction: "refund",
    type: "Income",
    category: "Store Refund",
    priority: 10,
  },

  // --- Income (CREDIT only — prevents debits from matching Paycheck!) ---
  {
    id: "default-clinica-payroll",
    label: "Clinica De Salud Payroll",
    pattern: "\\bclinica de salud\\b",
    matchType: "regex",
    direction: "in",
    type: "Income",
    category: "Paycheck",
    cleanDescription: "Clinica De Salud Payroll",
    priority: 20,
  },
  {
    id: "default-robert-half-payroll",
    label: "Robert Half Payroll",
    pattern: "\\brobert half\\b",
    matchType: "regex",
    direction: "in",
    type: "Income",
    category: "Paycheck",
    cleanDescription: "Robert Half Payroll",
    priority: 20,
  },
  {
    id: "default-school-refund",
    label: "LTCC / CSUMB Refund",
    pattern: "\\b(ltcc|csumb)\\b.*\\brefund\\b",
    matchType: "regex",
    direction: "in",
    type: "Income",
    category: "School Refund",
    priority: 20,
  },
  {
    id: "default-tax-refund",
    label: "IRS / CA State Tax Refund",
    pattern: "\\b(irs\\s+treas|franchise tax bd|casttaxrfd)\\b",
    matchType: "regex",
    direction: "in",
    type: "Income",
    category: "Tax Refund",
    priority: 20,
  },
  {
    id: "default-unemployment",
    label: "Unemployment Deposit",
    pattern: "\\bmoney network ui\\b",
    matchType: "regex",
    direction: "in",
    type: "Income",
    category: "Unemployment",
    priority: 20,
  },
  {
    id: "default-atm-cash-deposit",
    label: "ATM Cash Deposit",
    pattern: "^atm cash deposit\\b",
    matchType: "regex",
    direction: "in",
    type: "Income",
    category: "Cash Deposit",
    priority: 25,
  },
  {
    id: "default-atm-check-deposit",
    label: "ATM Check Deposit",
    pattern: "^atm check deposit\\b",
    matchType: "regex",
    direction: "in",
    type: "Income",
    category: "Mileage",
    priority: 25,
  },
  {
    id: "default-zelle-from-jessica",
    label: "Zelle from Jessica",
    pattern: "zelle payment from jessica",
    matchType: "contains",
    direction: "in",
    type: "Income",
    category: "Repayment",
    priority: 25,
  },
  {
    id: "default-class-action",
    label: "Class Action Settlement",
    pattern: "\\bclass action settlement\\b",
    matchType: "regex",
    direction: "in",
    type: "Income",
    category: "Side Hustle",
    priority: 25,
  },
  {
    id: "default-kikoff-credit",
    label: "KikOff Lending Payout",
    pattern: "\\bkikoff\\b",
    matchType: "regex",
    direction: "in",
    type: "Income",
    category: "Repayment",
    priority: 25,
  },

  // --- Transfers ---
  {
    id: "default-fidelity-xfer",
    label: "Fidelity Transfer",
    pattern: "\\bfidelity\\b",
    matchType: "regex",
    direction: "out",
    type: "Transfer",
    category: "Transfer",
    fromAccount: "Checking",
    toAccount: "Savings Pool",
    cleanDescription: "Transfer to Fidelity",
    priority: 30,
  },

  // --- Debts (exact suffixes only; blind autopays intentionally left for review!) ---
  {
    id: "default-discover",
    label: "Discover Card Payment",
    pattern: "^discover\\b",
    matchType: "regex",
    direction: "out",
    type: "Debt",
    category: "Discover It",
    priority: 35,
  },
  {
    id: "default-upstart",
    label: "Upstart Personal Loan",
    pattern: "\\bupstart network\\b",
    matchType: "regex",
    direction: "out",
    type: "Debt",
    category: "Personal Loans",
    priority: 35,
  },

  // --- Bills (fixed & recurring) ---
  {
    id: "default-pge",
    label: "PG&E Electricity",
    pattern: "^(pgande|pg&e)\\b",
    matchType: "regex",
    direction: "out",
    type: "Bill",
    category: "Electricity (PG&E)",
    cleanDescription: "PG&E",
    priority: 40,
  },
  {
    id: "default-att",
    label: "AT&T Internet",
    pattern: "^(att\\*bill|at&t\\b)",
    matchType: "regex",
    direction: "out",
    type: "Bill",
    category: "WiFi (AT&T)",
    cleanDescription: "AT&T Bill Payment",
    priority: 40,
  },
  {
    id: "default-cricket",
    label: "Cricket Wireless",
    pattern: "\\bcricket wireless\\b",
    matchType: "regex",
    direction: "out",
    type: "Bill",
    category: "Phone (Cricket)",
    priority: 40,
  },
  {
    id: "default-aspire",
    label: "Aspire General Insurance",
    pattern: "\\baspire general\\b",
    matchType: "regex",
    direction: "out",
    type: "Bill",
    category: "Auto Insurance",
    cleanDescription: "Aspire General Insurance",
    priority: 40,
  },
  {
    id: "default-dexcom",
    label: "Dexcom Medical",
    pattern: "\\bdexcom\\b",
    matchType: "regex",
    direction: "out",
    type: "Bill",
    category: "Health / Medical",
    cleanDescription: "Dexcom",
    priority: 40,
  },
  {
    id: "default-google-workspace",
    label: "Google Workspace (Mind Melt)",
    pattern: "google\\s+\\*(workspace_mi|gsuite_mindm)",
    matchType: "regex",
    direction: "out",
    type: "Bill",
    category: "Mind Melt",
    cleanDescription: "Google Workspace (Mind Melt)",
    priority: 40,
  },
  {
    id: "default-domains",
    label: "Squarespace / Porkbun Domains",
    pattern: "(sqsp\\*\\s*domain|\\bporkbun\\.com\\b)",
    matchType: "regex",
    direction: "out",
    type: "Bill",
    category: "Websites",
    priority: 40,
  },
  {
    id: "default-hbomax",
    label: "HBO Max",
    pattern: "\\bhbomax\\.com\\b",
    matchType: "regex",
    direction: "out",
    type: "Bill",
    category: "Subscriptions & Tech",
    cleanDescription: "HBO Max",
    priority: 40,
  },
  {
    id: "default-youtube-premium",
    label: "YouTube Premium",
    pattern: "google\\s+\\*youtubepremi",
    matchType: "regex",
    direction: "out",
    type: "Bill",
    category: "Subscriptions & Tech",
    cleanDescription: "YouTube Premium",
    priority: 40,
  },
  {
    id: "default-google-one",
    label: "Google One",
    pattern: "google\\s+\\*google one",
    matchType: "regex",
    direction: "out",
    type: "Bill",
    category: "Subscriptions & Tech",
    cleanDescription: "Google One",
    priority: 40,
  },
  {
    id: "default-kikoff",
    label: "KikOff Subscription / Lending",
    pattern: "\\bkikoff",
    matchType: "regex",
    direction: "out",
    type: "Bill",
    category: "KikOff",
    priority: 40,
  },
  {
    id: "default-prison",
    label: "Streets2Schools / Inmate / SmartComm",
    pattern: "\\b(streets2schools|inmate payment|smartcommunications)\\b",
    matchType: "regex",
    direction: "out",
    type: "Bill",
    category: "Prison / Classes",
    priority: 40,
  },

  // --- Specific overrides BEFORE broad word matches ---
  {
    id: "default-back-market",
    label: "Back Market Electronics",
    pattern: "\\bback market\\b",
    matchType: "regex",
    direction: "out",
    type: "Expense",
    category: "Electronics",
    cleanDescription: "Back Market",
    priority: 45,
  },
  {
    id: "default-best-buy",
    label: "Best Buy Electronics",
    pattern: "\\bbest\\s?buy\\b",
    matchType: "regex",
    direction: "out",
    type: "Expense",
    category: "Electronics",
    priority: 45,
  },
  {
    id: "default-google-games",
    label: "Google Play Games",
    pattern: "google\\s+\\*(the battle|egg inc|jp pokemon|pokemon|dark war)",
    matchType: "regex",
    direction: "out",
    type: "Expense",
    category: "Hobbies & Games",
    priority: 45,
  },

  // --- Girlfriend (Jessica) ---
  {
    id: "default-zelle-to-jessica",
    label: "Zelle to Jessica",
    pattern: "zelle payment to jessica",
    matchType: "contains",
    direction: "out",
    type: "Expense",
    category: "Jessica",
    priority: 50,
  },

  // --- Fuel (amount-aware for Fastrip!) ---
  {
    id: "default-fastrip-fuel",
    label: "912 Fastrip (Fuel > $25)",
    pattern: "\\bfastrip\\b",
    matchType: "regex",
    direction: "out",
    minAmount: 25.01,
    type: "Expense",
    category: "Fuel",
    cleanDescription: "912 Fastrip",
    priority: 55,
  },
  {
    id: "default-fastrip-snack",
    label: "912 Fastrip (Snacks ≤ $25)",
    pattern: "\\bfastrip\\b",
    matchType: "regex",
    direction: "out",
    maxAmount: 25,
    type: "Expense",
    category: "Snacks & Coffee",
    cleanDescription: "912 Fastrip",
    priority: 56,
  },
  {
    id: "default-chevron-arco-pilot",
    label: "Chevron / Arco / Pilot (Fuel > $15)",
    pattern: "\\b(chevron|arco|pilot|circlek)\\b",
    matchType: "regex",
    direction: "out",
    minAmount: 15.01,
    type: "Expense",
    category: "Fuel",
    priority: 57,
  },
  {
    id: "default-chevron-arco-pilot-snack",
    label: "Chevron / Arco / Pilot (Small ≤ $15)",
    pattern: "\\b(chevron|arco|pilot|circlek)\\b",
    matchType: "regex",
    direction: "out",
    maxAmount: 15,
    type: "Expense",
    category: "Snacks & Coffee",
    priority: 58,
  },

  // --- Groceries ---
  {
    id: "default-groceries",
    label: "Grocery Stores",
    pattern: "\\b(foodsco|la barata|rancho san miguel|safeway|vallarta|la michoacana|el rey market|el pueblo market|king soopers|lucky|smart and final|lassen s market|la esperanza market|san miguel market|santa cruz market|barn fresh)\\b",
    matchType: "regex",
    direction: "out",
    type: "Expense",
    category: "Groceries",
    priority: 60,
  },

  // --- Car Maintenance ---
  {
    id: "default-car-maint",
    label: "Auto Parts & Service",
    pattern: "\\b(o'reilly|rock auto|autozone|pick-n-pull|el camino tires|izzys auto|ca dmv|air/vac global|car wash)\\b",
    matchType: "regex",
    direction: "out",
    type: "Expense",
    category: "Car Maintenance",
    priority: 60,
  },

  // --- Fast Food ---
  {
    id: "default-fast-food",
    label: "Fast Food & Takeout",
    pattern: "\\b(carls jr|mcdonald's|in-n-out|burger king|little caesars|subway|jack in the box|five guys|el tamalaso|el grullense|tacos|cocina 1932|doordash|west coast weenies|hot birds|carlitos|crispng|crispn|angry chickz|tacos de canasta)\\b",
    matchType: "regex",
    direction: "out",
    type: "Expense",
    category: "Fast Food",
    priority: 60,
  },

  // --- Restaurant ---
  {
    id: "default-restaurant",
    label: "Sit-Down Restaurants",
    pattern: "\\b(peking express|denny's|whitey's|black bear diner|texas roadhouse|first awakenings|chili's|victorian corner|chef lee|bowl izakaya|pho duy|cafe bluebird|loveland breakfast|oak and maple|tesoro vino|portobello|gabilan pizza|heirloom pizza|el rinconcito|golden star|mi taqueria|bb diner|wakatobi)\\b",
    matchType: "regex",
    direction: "out",
    type: "Expense",
    category: "Restaurant",
    priority: 60,
  },

  // --- Snacks & Coffee ---
  {
    id: "default-snacks-coffee",
    label: "Coffee, Bakeries & Snacks",
    pattern: "\\b(starbucks|kb cafe|dutch bros|beerded bean|emma's bakery|panaderia jalisco|la plaza bakery|lafayette bakery|neveria|dulceria|quik mart|santa fe foods|cauldron espresso|queen city|kimmie's cork|7-eleven|trees amigos|fresas|canteen vending|prime time nutrition|noco cat cafe|wrath wines|monterey peninsula d)\\b",
    matchType: "regex",
    direction: "out",
    type: "Expense",
    category: "Snacks & Coffee",
    priority: 60,
  },

  // --- Health & Personal Care ---
  {
    id: "default-health-personal",
    label: "Pharmacy, Optical & Personal Care",
    pattern: "\\b(cvs/pharm|walgreens|rite aid|ouraring|jins eyewear|stanton optical|ulta|carisma beauty|barber)\\b",
    matchType: "regex",
    direction: "out",
    type: "Expense",
    category: "Health & Personal Care",
    priority: 60,
  },

  // --- Home & Hardware ---
  {
    id: "default-home-hardware",
    label: "Hardware, Household & Water",
    pattern: "\\b(home depot|lowe's|ace hardware|ace hdwe|harbor freight|pnr hardware|dollar general|dollar tree|pacheco water|csc serviceworks|mp vacuum|usps po|fedex office|pac n ship|copymat)\\b",
    matchType: "regex",
    direction: "out",
    type: "Expense",
    category: "Home & Hardware",
    priority: 60,
  },

  // --- Pets ---
  {
    id: "default-pets",
    label: "Pets & Supplies",
    pattern: "\\b(petsmart|pet fun|tractor supply)\\b",
    matchType: "regex",
    direction: "out",
    type: "Expense",
    category: "Pets",
    priority: 60,
  },

  // --- Thrifting & Clothing ---
  {
    id: "default-thrifting",
    label: "Thrifting & Apparel",
    pattern: "\\b(goodwill|savers|salvation army|thrif|old navy|vans|hot topic|depop|dr\\.? martens|rei )\\b",
    matchType: "regex",
    direction: "out",
    type: "Expense",
    category: "Thrifting & Clothing",
    priority: 60,
  },

  // --- Hobbies & Games ---
  {
    id: "default-hobbies",
    label: "Games, Crafts & Outings",
    pattern: "\\b(mendozas family|mendoza's family|steamgames|steam purchase|nintendo|humblebundle|marvelrivals|michaels stores|more than sewing|barnesnoble|recycled records|maya cinemas|amc |escape room|round1|spencer gifts|downtown oddity|old town antiques|butler amusements|pg museum|spirit halloween|miniso|scenic city oddit)\\b",
    matchType: "regex",
    direction: "out",
    type: "Expense",
    category: "Hobbies & Games",
    priority: 60,
  },

  // --- School & Career ---
  {
    id: "default-school",
    label: "Education & Certifications",
    pattern: "\\b(csumb|comptia|college transcript|parchment|calstateapply|letsdefend|tryhackme|networkchuck|ap score|nci affiliates)\\b",
    matchType: "regex",
    direction: "out",
    type: "Expense",
    category: "School & Career",
    priority: 60,
  },

  // --- Travel & Transit ---
  {
    id: "default-travel",
    label: "Parking, Transit & Travel",
    pattern: "\\b(sfo prepaid park|way\\.com|city taxicab|hearst parking|cannery row garage|laz pkg|mst tap to ride|oakland parking|redwood city parking)\\b",
    matchType: "regex",
    direction: "out",
    type: "Expense",
    category: "Travel & Transit",
    priority: 60,
  },
];

/**
 * Check why a transaction intentionally requires manual review rather than guessing.
 */
export function getReviewReason(tx) {
  const raw = String(tx?.rawDescription || tx?.description || "").toLowerCase();
  if (/^atm withdrawal\b/.test(raw) || /^atm cash\b/.test(raw)) {
    return "ATM cash — choose Rent, Spiritual, or Cash";
  }
  if (/^chase credit crd autopay\b/.test(raw)) {
    return "Ambiguous Chase autopay — pick card (Amazon / Freedom / Sapphire)";
  }
  if (/^capital one\b/.test(raw)) {
    return "Ambiguous Capital One payment — pick Capital One 1 or 2";
  }
  if (/^payment to chase card ending in (\d{4})/.test(raw)) {
    const suffix = raw.match(/(\d{4})/)[1];
    return `Assign Chase card ending in ${suffix} (save rule once!)`;
  }
  if (/credit one bank\s+payment\s+(\d+)/.test(raw)) {
    const suffix = raw.match(/payment\s+(\d+)/)[1];
    return `Assign Credit One account ${suffix} (save rule once!)`;
  }
  return null;
}

/**
 * Safely test whether a single rule matches a transaction.
 */
export function ruleMatchesTransaction(rule, tx) {
  if (!rule || !tx) return false;

  // Direction guard (prevents debits from ever matching Income rules)
  if (rule.direction && tx.direction && rule.direction !== tx.direction) {
    return false;
  }

  // Optional amount bands
  const amt = Math.abs(parseFloat(tx.amount || 0));
  if (rule.minAmount !== undefined && rule.minAmount !== null && rule.minAmount !== "") {
    if (amt < parseFloat(rule.minAmount)) return false;
  }
  if (rule.maxAmount !== undefined && rule.maxAmount !== null && rule.maxAmount !== "") {
    if (amt > parseFloat(rule.maxAmount)) return false;
  }

  const hay = String(tx.rawDescription || tx.description || "").toLowerCase();
  const key = String(tx.merchantKey || "").toLowerCase();
  const pattern = String(rule.pattern || "").trim();
  if (!pattern) return false;

  if (rule.matchType === "merchantKey") {
    return key !== "" && key === pattern.toLowerCase();
  }
  if (rule.matchType === "contains") {
    return hay.includes(pattern.toLowerCase());
  }
  if (rule.matchType === "word") {
    const escaped = pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`\\b${escaped}\\b`, "i").test(hay);
  }
  // default: regex
  try {
    return new RegExp(pattern, "i").test(hay);
  } catch {
    return false;
  }
}

/**
 * Find the highest-priority matching rule for a transaction.
 * User rules always take precedence over built-in defaults.
 */
export function matchCategoryRule(tx, userRules = [], includeDefaults = true) {
  const orderedUser = [...userRules].sort((a, b) => (a.priority ?? 1) - (b.priority ?? 1));
  for (const rule of orderedUser) {
    if (ruleMatchesTransaction(rule, tx)) {
      return { rule, isUserRule: true };
    }
  }

  if (includeDefaults) {
    const orderedDefaults = [...DEFAULT_CATEGORY_RULES].sort(
      (a, b) => (a.priority ?? 50) - (b.priority ?? 50)
    );
    for (const rule of orderedDefaults) {
      if (ruleMatchesTransaction(rule, tx)) {
        return { rule, isUserRule: false };
      }
    }
  }

  return null;
}

/**
 * Categorize a normalized transaction using user rules + defaults.
 */
export function categorizeTransaction(tx, userRules = [], includeDefaults = true) {
  const match = matchCategoryRule(tx, userRules, includeDefaults);
  if (match) {
    return {
      type: match.rule.type,
      category: match.rule.category,
      fromAccount: match.rule.fromAccount || tx.fromAccount,
      toAccount: match.rule.toAccount || tx.toAccount,
      description: match.rule.cleanDescription || tx.description,
      matchedRuleId: match.rule.id,
      matchedRuleLabel: match.rule.label || match.rule.pattern,
      isUserRule: match.isUserRule,
      needsReview: false,
      needsReviewReason: null,
    };
  }

  return {
    type: tx.direction === "in" ? "Income" : tx.direction === "refund" ? "Income" : "Expense",
    category: "Uncategorized",
    description: tx.description,
    matchedRuleId: null,
    matchedRuleLabel: null,
    isUserRule: false,
    needsReview: true,
    needsReviewReason: getReviewReason(tx) || "New merchant — assign once to remember",
  };
}

/**
 * Find all uncategorized transactions that match a given rule (used by the
 * Review Desk "Save rule & apply to all matching" button).
 */
export function findMatchingUncategorized(transactions = [], rule, excludeId = null) {
  return transactions.filter((tx) => {
    if (!tx || tx.category !== "Uncategorized") return false;
    if (excludeId && tx.id === excludeId) return false;
    const txWithDir = {
      ...tx,
      direction: tx.direction || (tx.type === "Income" ? "in" : "out"),
    };
    return ruleMatchesTransaction(rule, txWithDir);
  });
}

/**
 * Build a reusable rule object directly from a reviewed transaction.
 */
export function buildRuleFromTransaction(tx, { type, category, pattern, matchType, label }) {
  const rawDesc = String(tx?.rawDescription || tx?.description || "").trim();
  const cardSuffixMatch = rawDesc.match(/ending in (\d{4})/i);
  const creditOneMatch = rawDesc.match(/credit one bank\s+payment\s+(\d+)/i);

  let derivedPattern = pattern;
  let derivedMatchType = matchType;
  let derivedLabel = label;

  if (!derivedPattern) {
    if (cardSuffixMatch) {
      derivedPattern = `ending in ${cardSuffixMatch[1]}`;
      derivedMatchType = "contains";
      derivedLabel = `Chase Card ...${cardSuffixMatch[1]}`;
    } else if (creditOneMatch) {
      derivedPattern = creditOneMatch[1];
      derivedMatchType = "contains";
      derivedLabel = `Credit One ...${creditOneMatch[1].slice(-4)}`;
    } else if (tx?.merchantKey) {
      derivedPattern = tx.merchantKey;
      derivedMatchType = "merchantKey";
      derivedLabel = tx.description || tx.merchantKey;
    } else {
      derivedPattern = rawDesc.slice(0, 28);
      derivedMatchType = "contains";
      derivedLabel = derivedPattern;
    }
  }

  return {
    id: `rule-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    label: derivedLabel || derivedPattern,
    pattern: derivedPattern,
    matchType: derivedMatchType || "contains",
    direction: tx?.direction || (type === "Income" ? "in" : "out"),
    type,
    category,
    priority: 1,
  };
}
