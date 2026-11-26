import assert from "node:assert/strict";
import test from "node:test";
import { getResellStockChanges } from "./resell-inventory";

test("new accessory sale deducts its quantity", () => {
  assert.deepEqual(getResellStockChanges(null, {
    itemType: "Accessory", accessoryId: "acc-1", quantity: 4,
  }), [{
    itemType: "Accessory", inventoryId: "acc-1", rollId: undefined, quantityToDeduct: 4,
  }]);
});

test("editing a sale deducts only the increase or returns the decrease", () => {
  const previous = { itemType: "Accessory" as const, accessoryId: "acc-1", quantity: 4 };
  assert.equal(getResellStockChanges(previous, { ...previous, quantity: 7 })[0].quantityToDeduct, 3);
  assert.equal(getResellStockChanges(previous, { ...previous, quantity: 2 })[0].quantityToDeduct, -2);
  assert.deepEqual(getResellStockChanges(previous, { ...previous }), []);
});

test("changing a sale item returns old stock and deducts new stock", () => {
  assert.deepEqual(getResellStockChanges(
    { itemType: "Accessory", accessoryId: "acc-1", quantity: 5 },
    { itemType: "PPF", ppfBrandId: "brand-2", ppfRollId: "roll-3", sqft: 12.5 },
  ), [
    { itemType: "Accessory", inventoryId: "acc-1", rollId: undefined, quantityToDeduct: -5 },
    { itemType: "PPF", inventoryId: "brand-2", rollId: "roll-3", quantityToDeduct: 12.5 },
  ]);
});

test("deleting an existing PPF sale returns its exact area", () => {
  assert.deepEqual(getResellStockChanges({
    itemType: "PPF", ppfBrandId: "brand-1", ppfRollId: "roll-2", sqft: 37.25,
  }, null), [{
    itemType: "PPF", inventoryId: "brand-1", rollId: "roll-2", quantityToDeduct: -37.25,
  }]);
});
