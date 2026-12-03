import assert from "node:assert/strict";
import test from "node:test";
import { createInvoicePdf } from "./invoice-pdf";
import { buildThermalReceipt } from "../client/src/lib/thermal-receipt";
import { calculateInvoice } from "../shared/gst";

const invoice = {
  invoiceNo: "TEST-SPLIT",
  customerName: "Test customer",
  phoneNumber: "0000000000",
  customerGstNumber: "TEST-CUSTOMER-GSTIN",
  items: [{ name: "Test service", type: "Service", price: 5000, quantity: 1 }],
  subtotal: 5000,
  gstPercentage: 18,
  gstAmount: 900,
  totalAmount: 5000,
  date: "2026-10-02",
};

for (const gstMode of ["inclusive", "exclusive", undefined] as const) {
  for (const gstPercentage of [18, 0]) {
    test(`AGNX PDF hides GST with stored mode ${gstMode} and rate ${gstPercentage}`, () => {
      const pdf = createInvoicePdf({
        ...invoice, business: "AGNX", gstMode, gstPercentage,
      }).toString("latin1");

      assert.doesNotMatch(pdf, /GST/);
      assert.match(pdf, /Subtotal/i);
      assert.match(pdf, /INR 5,000/);
    });

    test(`AGNX thermal receipt hides GST with stored mode ${gstMode} and rate ${gstPercentage}`, () => {
      const receipt = buildThermalReceipt({
        ...invoice, business: "AGNX", gstMode, gstPercentage,
      });

      assert.doesNotMatch(receipt, /GST/);
      assert.match(receipt, /Subtotal/);
      assert.match(receipt, /Rs\.5,000/);
    });
  }
}

for (const gstMode of ["inclusive", "exclusive"] as const) {
  test(`Auto Gamma ${gstMode} PDF preserves GST wording and totals`, () => {
    const totalAmount = gstMode === "inclusive" ? 5000 : 5900;
    const pdf = createInvoicePdf({
      ...invoice, business: "Auto Gamma", gstMode, totalAmount,
    }).toString("latin1");

    assert.match(pdf, /SGST @ 9\.00%/);
    assert.match(pdf, /CGST @ 9\.00%/);
    const componentAmount = gstMode === "inclusive" ? "381\\.35" : "450\\.00";
    assert.match(pdf, new RegExp(`INR ${componentAmount}`));
    assert.match(pdf, /TEST-CUSTOMER-GSTIN/);
    assert.match(pdf, gstMode === "inclusive" ? /INR 5,000\.00/ : /INR 5,900\.00/);
    if (gstMode === "inclusive") {
      assert.ok(pdf.includes("Gross Amount"));
      assert.ok(pdf.includes("incl. GST"));
      assert.ok(pdf.includes("Prices are inclusive of GST"));
    } else {
      assert.doesNotMatch(pdf, /Prices are inclusive of GST/);
    }
  });

  test(`Auto Gamma ${gstMode} thermal receipt preserves GST wording and totals`, () => {
    const totalAmount = gstMode === "inclusive" ? 5000 : 5900;
    const receipt = buildThermalReceipt({
      ...invoice, business: "Auto Gamma", gstMode, totalAmount,
    });

    assert.match(receipt, /SGST @ 9\.00%/);
    assert.match(receipt, /CGST @ 9\.00%/);
    const componentAmount = gstMode === "inclusive" ? "381\\.35" : "450\\.00";
    assert.match(receipt, new RegExp(`Rs\\.${componentAmount}`));
    assert.match(receipt, /TEST-CUSTOMER-GSTIN/);
    assert.match(receipt, gstMode === "inclusive" ? /Rs\.5,000\.00/ : /Rs\.5,900\.00/);
    if (gstMode === "inclusive") {
      assert.match(receipt, /Gross Amount \(incl\. GST\)/);
      assert.match(receipt, /Prices are inclusive of GST/);
    } else {
      assert.doesNotMatch(receipt, /Prices are inclusive of GST/);
    }
  });
}

const acceptanceCases = [
  {
    name: "T1 inclusive one-line invoice",
    items: [{ name: "Accessory", price: 900, quantity: 1, type: "Accessory" }],
    discount: 50,
    gstMode: "inclusive" as const,
    expected: ["720.34", "64.83", "850.00"],
  },
  {
    name: "T2 exclusive multi-line invoice",
    items: [
      { name: "Service one", price: 1000, quantity: 1, type: "Service" },
      { name: "Service two", price: 3000, quantity: 1, type: "Service" },
    ],
    discount: 500,
    gstMode: "exclusive" as const,
    expected: ["3,500.00", "315.00", "4,130.00"],
  },
  {
    name: "T3 inclusive multi-line invoice",
    items: [
      { name: "Service one", price: 1000, quantity: 1, type: "Service" },
      { name: "Service two", price: 3000, quantity: 1, type: "Service" },
    ],
    discount: 500,
    gstMode: "inclusive" as const,
    expected: ["2,966.10", "266.95", "3,500.00"],
  },
  {
    name: "T4 inclusive odd-paisa invoice",
    items: [{ name: "Service", price: 100, quantity: 1, type: "Service" }],
    discount: 0,
    gstMode: "inclusive" as const,
    expected: ["84.76", "7.62", "100.00"],
  },
];

for (const scenario of acceptanceCases) {
  test(`${scenario.name} keeps the calculated values in PDF and receipt`, () => {
    const calculation = calculateInvoice({
      items: scenario.items,
      discount: scenario.discount,
      gstRate: 18,
      gstMode: scenario.gstMode,
    });
    const printableInvoice = {
      ...invoice,
      business: "Auto Gamma",
      items: scenario.items,
      subtotal: calculation.summary.grossAmount,
      discount: scenario.discount,
      gstPercentage: 18,
      gstMode: scenario.gstMode,
      taxableValue: calculation.summary.taxableValue,
      cgstAmount: calculation.summary.cgstAmount,
      sgstAmount: calculation.summary.sgstAmount,
      gstAmount: calculation.summary.gstAmount,
      totalAmount: calculation.grandTotal,
    };
    const pdf = createInvoicePdf(printableInvoice).toString("latin1");
    const receipt = buildThermalReceipt(printableInvoice);

    assert.equal(calculation.summary.cgstAmount, calculation.summary.sgstAmount);
    assert.equal(
      Math.round((calculation.summary.taxableValue + calculation.summary.cgstAmount + calculation.summary.sgstAmount) * 100),
      Math.round(calculation.grandTotal * 100),
    );
    for (const value of scenario.expected) {
      assert.ok(pdf.includes(`INR ${value}`), `PDF should show INR ${value}`);
      assert.ok(receipt.includes(`Rs.${value}`), `receipt should show Rs.${value}`);
    }
  });
}