import assert from "node:assert/strict";
import test from "node:test";
import { calculateBusinessInvoicePricing } from "./business-invoice-pricing";

test("Auto Gamma receives GST while AGNX remains tax-free on split job cards", () => {
  const pricing = calculateBusinessInvoicePricing({
    items: [
      { price: 200, quantity: 1, type: "Service", business: "Auto Gamma" },
      { price: 300, quantity: 1, type: "Service", business: "AGNX" },
    ],
    gstRate: 18,
    gstMode: "exclusive",
  });
  const autoGamma = pricing.find((entry) => entry.business === "Auto Gamma");
  const agnx = pricing.find((entry) => entry.business === "AGNX");

  assert.equal(autoGamma?.calculation.summary.cgstAmount, 18);
  assert.equal(autoGamma?.calculation.summary.sgstAmount, 18);
  assert.equal(autoGamma?.invoiceTotal, 236);
  assert.equal(agnx?.gstRate, 0);
  assert.equal(agnx?.calculation.summary.gstAmount, 0);
  assert.equal(agnx?.invoiceTotal, 300);
});

test("AGNX-only job cards do not show GST even when the job default is 18%", () => {
  const [agnx] = calculateBusinessInvoicePricing({
    items: [{ price: 200, quantity: 1, type: "Service", business: "AGNX" }],
    gstRate: 18,
    gstMode: "exclusive",
  });

  assert.equal(agnx.business, "AGNX");
  assert.equal(agnx.gstRate, 0);
  assert.equal(agnx.calculation.summary.gstAmount, 0);
  assert.equal(agnx.invoiceTotal, 200);
});

test("Auto Gamma including-GST invoices keep their entered total", () => {
  const [autoGamma] = calculateBusinessInvoicePricing({
    items: [{ price: 200, quantity: 1, type: "Service", business: "Auto Gamma" }],
    gstRate: 18,
    gstMode: "inclusive",
  });

  assert.equal(autoGamma.invoiceTotal, 200);
  assert.equal(autoGamma.calculation.summary.cgstAmount, autoGamma.calculation.summary.sgstAmount);
  assert.ok(autoGamma.calculation.summary.gstAmount > 0);
});
