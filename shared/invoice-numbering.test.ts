import assert from "node:assert/strict";
import test from "node:test";
import {
  formatInvoiceNumber,
  getInvoiceNumberBase,
  getNextInvoiceSequence,
  planInvoiceFinancialYearMigration,
} from "./invoice-numbering";

test("invoice numbers use the Indian April-to-March financial year", () => {
  assert.equal(formatInvoiceNumber("AG", "2026-11-26", 37), "AG-2026-27-11-037");
  assert.equal(formatInvoiceNumber("AGNX", "2027-03-31", 2), "AGNX-2026-27-03-002");
  assert.equal(formatInvoiceNumber("AG", "2027-04-01", 1), "AG-2027-28-04-001");
});

test("next invoice sequence advances only within the business and FY month", () => {
  const base = getInvoiceNumberBase("AG", "2026-11-26");
  assert.equal(
    getNextInvoiceSequence([
      "AG-2026-27-11-009",
      "AG-2026-27-11-037",
      "AGNX-2026-27-11-099",
      "AG-2026-27-10-100",
    ], base),
    38,
  );
});

test("migration adds fiscal years and preserves monthly sequences", () => {
  const changes = planInvoiceFinancialYearMigration([
    { id: "ag-37", invoiceNo: "AG-2026-11-037" },
    { id: "agnx-12", invoiceNo: "AGNX-2026-11-012" },
    { id: "march", invoiceNo: "AGNX-2027-03-004" },
    { id: "daily-1", invoiceNo: "AG-2026-11-30-01" },
    { id: "already-new", invoiceNo: "AG-2026-27-11-040" },
    { id: "resell", invoiceNo: "RS-0001" },
  ]);

  assert.deepEqual(changes, [
    { id: "ag-37", previousInvoiceNo: "AG-2026-11-037", invoiceNo: "AG-2026-27-11-037" },
    { id: "daily-1", previousInvoiceNo: "AG-2026-11-30-01", invoiceNo: "AG-2026-27-11-041" },
    { id: "agnx-12", previousInvoiceNo: "AGNX-2026-11-012", invoiceNo: "AGNX-2026-27-11-012" },
    { id: "march", previousInvoiceNo: "AGNX-2027-03-004", invoiceNo: "AGNX-2026-27-03-004" },
  ]);
});

test("a rerun leaves already migrated invoice numbers unchanged", () => {
  assert.deepEqual(
    planInvoiceFinancialYearMigration([
      { id: "ag-37", invoiceNo: "AG-2026-27-11-037" },
      { id: "agnx-12", invoiceNo: "AGNX-2026-27-11-012" },
    ]),
    [],
  );
});
