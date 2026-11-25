import test from "node:test";
import assert from "node:assert/strict";
import { createInvoicePdf } from "./invoice-pdf";

test("quotation PDF excludes draft-only disclaimers and invoice payment status", () => {
  const pdf = createInvoicePdf({
    invoiceNo: "QT-2026-11-001",
    business: "Auto Gamma",
    customerName: "Example Customer",
    phoneNumber: "9876543210",
    items: [{ name: "PPF installation", type: "PPF", quantity: 1, price: 100 }],
    subtotal: 100,
    gstPercentage: 18,
    gstMode: "exclusive",
    gstAmount: 18,
    totalAmount: 118,
    date: "2026-11-23",
    payments: [],
    documentType: "quotation",
  }).toString("latin1");

  assert.match(pdf, /QUOTATION DETAILS/);
  assert.doesNotMatch(pdf, /Quotation - Draft Only/);
  assert.doesNotMatch(pdf, /not a tax invoice or job card/);
  assert.doesNotMatch(pdf, /PAYMENT STATUS/);
});
