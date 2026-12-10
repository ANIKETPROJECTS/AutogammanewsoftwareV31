import assert from "node:assert/strict";
import test from "node:test";
import {
  accessoryPurchaseExtractionSchema,
  ppfPurchaseExtractionSchema,
} from "./vendor-purchase-extraction";

test("accepts nullable extraction fields so uncertain values stay blank", () => {
  const parsed = ppfPurchaseExtractionSchema.parse({
    itemType: "PPF",
    receivedDate: null,
    documentNumber: null,
    documentDate: null,
    gstType: null,
    gstRate: null,
    documentTaxableBase: null,
    documentTaxTotal: null,
    documentGrandTotal: null,
    items: [{
      name: "Garware Plus Gloss",
      rollName: "26PEM7123",
      rollCount: 1,
      hsnCode: "3919",
      quantity: 250,
      netWeightKg: 9.75,
      unitCost: 37500,
      purchaseCostReference: null,
    }],
  });

  assert.equal(parsed.items[0].unitCost, 37500);
  assert.equal(parsed.items[0].netWeightKg, 9.75);
  assert.equal(parsed.items[0].purchaseCostReference, null);
  assert.equal(parsed.gstType, null);
});

test("rejects unsupported units and malformed received dates", () => {
  const base = {
    itemType: "Accessory",
    receivedDate: "not-a-date",
    documentNumber: null,
    documentDate: null,
    gstType: null,
    gstRate: null,
    documentTaxableBase: null,
    documentTaxTotal: null,
    documentGrandTotal: null,
    items: [{
      name: "Dash Camera",
      categoryName: "Electronics",
      hsnCode: "852580",
      quantity: 2,
      unit: "carton",
      purchaseUnitCost: 4500,
    }],
  };

  assert.equal(accessoryPurchaseExtractionSchema.safeParse(base).success, false);
});
