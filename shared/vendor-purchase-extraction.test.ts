import assert from "node:assert/strict";
import test from "node:test";
import { vendorPurchaseExtractionSchema } from "./vendor-purchase-extraction";

test("accepts nullable extraction fields so uncertain values stay blank", () => {
  const parsed = vendorPurchaseExtractionSchema.parse({
    documentType: "ppf",
    receivedDate: null,
    documentNumber: null,
    documentDate: null,
    gstType: null,
    gstRate: null,
    items: [{
      name: "Garware Plus Gloss",
      categoryName: null,
      rollName: "26PEM7123",
      hsnCode: "3919",
      quantity: 250,
      unit: "sqft",
      cost: 37500,
      purchaseCostReference: null,
    }],
  });

  assert.equal(parsed.items[0].cost, 37500);
  assert.equal(parsed.items[0].purchaseCostReference, null);
  assert.equal(parsed.gstType, null);
});

test("rejects unsupported units and malformed received dates", () => {
  const base = {
    documentType: "accessory",
    receivedDate: "not-a-date",
    documentNumber: null,
    documentDate: null,
    gstType: null,
    gstRate: null,
    items: [{
      name: "Dash Camera",
      categoryName: "Electronics",
      rollName: null,
      hsnCode: "852580",
      quantity: 2,
      unit: "carton",
      cost: 4500,
      purchaseCostReference: null,
    }],
  };

  assert.equal(vendorPurchaseExtractionSchema.safeParse(base).success, false);
});
