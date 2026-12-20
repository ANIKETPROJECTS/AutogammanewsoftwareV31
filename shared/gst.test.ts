import assert from "node:assert/strict";
import test from "node:test";
import { calculateInvoice } from "./gst";
import { jobCardSchema } from "./schema";

const money = (value: number) => Math.round(value * 100);

function assertBalanced(result: ReturnType<typeof calculateInvoice>, expectedTotal: number, mode: "inclusive" | "exclusive") {
  const { summary } = result;
  assert.equal(summary.cgstAmount, summary.sgstAmount);
  assert.equal(money(summary.taxableValue + summary.cgstAmount + summary.sgstAmount), money(expectedTotal));
  assert.equal(money(result.grandTotal), money(expectedTotal));
  if (mode === "inclusive") {
    assert.equal(money(summary.grossAmount - summary.discountAmount), money(expectedTotal));
  }
}

test("inclusive single line extracts GST after discount in paise", () => {
  const result = calculateInvoice({
    items: [{ name: "Accessory", price: 900, quantity: 1 }],
    discount: 50,
    gstRate: 18,
    gstMode: "inclusive",
  });
  assert.deepEqual(
    [
      result.summary.grossAmount,
      result.summary.discountAmount,
      result.summary.taxableValue,
      result.summary.cgstAmount,
      result.summary.sgstAmount,
      result.grandTotal,
    ],
    [900, 50, 720.34, 64.83, 64.83, 850],
  );
  assertBalanced(result, 850, "inclusive");
});

test("exclusive discount allocation preserves existing invoice total", () => {
  const result = calculateInvoice({
    items: [{ price: 1000, quantity: 1 }, { price: 3000, quantity: 1 }],
    discount: 500,
    gstRate: 18,
    gstMode: "exclusive",
  });
  assert.deepEqual(
    [
      result.summary.taxableValue,
      result.summary.cgstAmount,
      result.summary.sgstAmount,
      result.grandTotal,
    ],
    [3500, 315, 315, 4130],
  );
  assertBalanced(result, 4130, "exclusive");
  assert.deepEqual(result.lines.map((line) => line.invoiceDiscountAllocation), [125, 375]);
});

test("a new Auto Gamma job card's default produces 9% CGST and 9% SGST", () => {
  const job = jobCardSchema.parse({
    jobNo: "JC-GST-DEFAULT-001",
    customerName: "Test Customer",
    phoneNumber: "9876543210",
    make: "Toyota",
    model: "Corolla",
    licensePlate: "MH 12 AB 1234",
    services: [],
    ppfs: [],
    accessories: [],
    paintingDenting: [],
    estimatedCost: 1000,
  });
  const result = calculateInvoice({
    items: [{ name: "Service", price: 1000, quantity: 1 }],
    discount: 0,
    gstRate: job.gst,
    gstMode: job.gstMode,
  });

  assert.deepEqual(
    [
      result.summary.taxableValue,
      result.summary.cgstAmount,
      result.summary.sgstAmount,
      result.grandTotal,
    ],
    [1000, 90, 90, 1180],
  );
});

test("inclusive multi-line result reconciles line rounding to invoice taxable amount", () => {
  const result = calculateInvoice({
    items: [{ price: 1000, quantity: 1 }, { price: 3000, quantity: 1 }],
    discount: 500,
    gstRate: 18,
    gstMode: "inclusive",
  });
  assert.deepEqual(
    [
      result.summary.taxableValue,
      result.summary.cgstAmount,
      result.summary.sgstAmount,
      result.grandTotal,
    ],
    [2966.1, 266.95, 266.95, 3500],
  );
  assertBalanced(result, 3500, "inclusive");
  assert.equal(
    money(result.lines.reduce((sum, line) => sum + Number(line.taxableValue), 0)),
    money(result.summary.taxableValue),
  );
});

test("inclusive odd-paise GST keeps equal tax components", () => {
  const result = calculateInvoice({
    items: [{ price: 100, quantity: 1 }],
    discount: 0,
    gstRate: 18,
    gstMode: "inclusive",
  });
  assert.deepEqual(
    [
      result.summary.taxableValue,
      result.summary.cgstAmount,
      result.summary.sgstAmount,
      result.grandTotal,
    ],
    [84.76, 7.62, 7.62, 100],
  );
  assertBalanced(result, 100, "inclusive");
});

test("line-level discounts are applied before the invoice discount", () => {
  const result = calculateInvoice({
    items: [{ price: 100, quantity: 1, discount: 10 }, { price: 100, quantity: 1 }],
    discount: 20,
    gstRate: 0,
    gstMode: "exclusive",
  });
  assert.equal(result.summary.discountAmount, 30);
  assert.equal(result.summary.taxableValue, 170);
  assert.deepEqual(result.lines.map((line) => line.totalDiscount), [20, 10]);
});
