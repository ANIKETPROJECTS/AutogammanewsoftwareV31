import assert from "node:assert/strict";
import { test } from "node:test";
import type { ResellOrder } from "@shared/schema";
import { buildResellBuyerProfiles, getResellOrderTotal } from "./resell-utils";

function sale(overrides: Partial<ResellOrder>): ResellOrder {
  return {
    id: "sale-1",
    date: "2026-11-20",
    buyerName: "Shine N Glow",
    buyerPhone: "98765-43210",
    buyerGstin: "",
    itemType: "Accessory",
    accessoryId: "accessory-1",
    accessoryName: "Microfiber cloth",
    accessoryCategory: "Care",
    quantity: 1,
    ppfBrandId: "",
    ppfBrandName: "",
    ppfRollId: "",
    ppfRollName: "",
    sqft: 0,
    unitPrice: 100,
    totalAmount: 100,
    gstType: "None",
    gstPercentage: 0,
    cgstPercentage: 0,
    sgstPercentage: 0,
    igstPercentage: 0,
    gstAmount: 0,
    grandTotal: 100,
    hsnCode: "",
    invoiceNo: "RS-0001",
    paymentMode: "Cash",
    notes: "",
    createdAt: "2026-11-20T10:00:00.000Z",
    ...overrides,
  };
}

test("buyer profiles combine sales by normalized phone and sum invoice totals", () => {
  const orders = [
    sale({ id: "sale-1", grandTotal: 100, totalAmount: 100 }),
    sale({
      id: "sale-2",
      date: "2026-11-25",
      buyerName: "Shine N Glow Store",
      buyerPhone: "9876543210",
      grandTotal: 120,
      totalAmount: 100,
      gstAmount: 20,
    }),
  ];

  const [buyer] = buildResellBuyerProfiles(orders);
  assert.equal(buildResellBuyerProfiles(orders).length, 1);
  assert.equal(buyer.sales.length, 2);
  assert.equal(buyer.totalValue, 220);
  assert.equal(buyer.phone, "9876543210");
  assert.equal(buyer.name, "Shine N Glow Store");
});

test("buyer profiles use normalized name when no phone exists", () => {
  const orders = [
    sale({ buyerName: "  Local Store ", buyerPhone: "" }),
    sale({ id: "sale-2", buyerName: "local store", buyerPhone: "" }),
  ];

  assert.equal(buildResellBuyerProfiles(orders).length, 1);
});

test("sale totals prefer saved grand total and calculate tax for older records", () => {
  assert.equal(getResellOrderTotal(sale({ totalAmount: 100, gstType: "External", gstPercentage: 18, grandTotal: 0 })), 118);
  assert.equal(getResellOrderTotal(sale({ totalAmount: 100, grandTotal: 123 })), 123);
});
