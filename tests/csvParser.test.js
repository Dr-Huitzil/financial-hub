import test from "node:test";
import assert from "node:assert/strict";
import {
  buildMerchantKey,
  cleanChaseDescription,
  detectCsvFormat,
  extractCardSuffix,
  extractPurchaseDate,
  parseChaseCheckingCsv,
  parseCoveExportCsv,
  parseCsv,
} from "../src/domain/csvParser.js";

test("parseCsv handles quoted fields, escaped quotes, and CRLF", () => {
  const rows = parseCsv('A,B,C\r\n1,"hello, ""world""",3\r\n');
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[1], ["1", 'hello, "world"', "3"]);
});

test("detectCsvFormat distinguishes Chase checking vs Cove export", () => {
  assert.equal(
    detectCsvFormat(["Details", "Posting Date", "Description", "Amount", "Type", "Balance"]),
    "chase_checking"
  );
  assert.equal(
    detectCsvFormat(["Date", "Type", "Category", "Amount", "Account", "Description"]),
    "cove_export"
  );
});

test("extractPurchaseDate handles year rollover from Dec to Jan", () => {
  assert.equal(
    extractPurchaseDate("WAY.COM* WAY.COM*AIRPO WAY.COM CA            12/31", "2026-01-02"),
    "2025-12-31"
  );
  assert.equal(
    extractPurchaseDate("ATM WITHDRAWAL                       001154  11/18502 EL CA", "2026-11-18"),
    "2026-11-18"
  );
});

test("cleanChaseDescription preserves Chase card endings, ARCO, and Pilot", () => {
  assert.equal(
    cleanChaseDescription("Payment to Chase card ending in 6148 08/03"),
    "Chase Card Payment (...6148)"
  );
  assert.equal(
    cleanChaseDescription("Credit One Bank  Payment    48650374        WEB ID: WEB000004"),
    "Credit One Payment (...0374)"
  );
  assert.equal(extractCardSuffix("Payment to Chase card ending in 0817 01/20"), "0817");
  assert.equal(extractCardSuffix("Credit One Bank  Payment    54634740"), "54634740");
  assert.match(cleanChaseDescription("ARCO#83848ARCO GREENFIELD CA 04/10"), /ARCO/i);
  assert.match(cleanChaseDescription("PILOT #0237 SALINAS CA 11/19"), /PILOT/i);
});

test("buildMerchantKey collapses store variants cleanly", () => {
  assert.equal(buildMerchantKey("FOODSCO #0387 SOLEDAD CA 12/18"), "foodsco");
  assert.equal(buildMerchantKey("FOODSCO # 2443 DE LA R SOLEDAD CA 06/11"), "foodsco");
  assert.equal(buildMerchantKey("LA BARATA GF LL GREENFIELD CA 12/06"), "la-barata");
  assert.equal(buildMerchantKey("LA BARATA GF LLC GREENFIELD CA 11/11"), "la-barata");
});

test("parseChaseCheckingCsv detects positive DEBIT rows as refunds", () => {
  const csv = [
    "Details,Posting Date,Description,Amount,Type,Balance,Check or Slip #",
    'DEBIT,03/13/2026,"SALINAS ACE HARDWARE SALINAS CA              03/12",26.21,DEBIT_CARD,14421.16,,',
    'DEBIT,12/18/2026,"FOODSCO #0387 SOLEDAD CA                     12/18",-81.29,DEBIT_CARD,44926.52,,',
  ].join("\n");

  const rows = parseChaseCheckingCsv(csv);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].direction, "refund");
  assert.equal(rows[0].isRefund, true);
  assert.equal(rows[0].amount, 26.21);
  assert.equal(rows[0].date, "2026-03-12");
  assert.equal(rows[1].direction, "out");
  assert.equal(rows[1].amount, 81.29);
  assert.equal(rows[1].bankBalance, 44926.52);
});

test("parseCoveExportCsv preserves human description notes and IDs", () => {
  const csv = [
    "Date,Type,Category,Amount,Account,From Account,To Account,Description,Person,Paid,ID",
    "2026-06-25,Expense,Jessica,105.00,Checking,,,Nails,,,f8X9vF8e3tx804Uz8cS7",
  ].join("\n");
  const rows = parseCoveExportCsv(csv);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].description, "Nails");
  assert.equal(rows[0].category, "Jessica");
  assert.equal(rows[0].id, "f8X9vF8e3tx804Uz8cS7");
});
