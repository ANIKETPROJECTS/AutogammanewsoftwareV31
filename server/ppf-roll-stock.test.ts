import assert from "node:assert/strict";
import test from "node:test";
import { deductPpfRollUsages, getPpfRollUsages } from "./ppf-roll-stock";

test("uses structured per-roll usage once instead of also counting summary fields", () => {
  const usages = getPpfRollUsages({
    rollId: "roll-1",
    rollUsed: 200,
    rollsUsed: [{ rollId: "roll-1", rollName: "Front Roll", rollUsed: 200 }],
    name: "Film\nQuantity: 200sqft (from Front Roll)",
  });
  const rolls = [{ id: "roll-1", name: "Front Roll", stock: 250 }];

  assert.equal(usages.length, 1);
  assert.equal(deductPpfRollUsages(rolls, usages), true);
  assert.equal(rolls[0].stock, 50);
});

test("parses a complete legacy roll name containing spaces", () => {
  assert.deepEqual(
    getPpfRollUsages({ name: "Film\nQuantity: 12.5sqft (from Front Window Roll)" }),
    [{ rollName: "Front Window Roll", rollUsed: 12.5 }],
  );
});

test("does not guess a legacy usage when multiple rolls share the name", () => {
  const rolls = [
    { name: "Front Roll", stock: 50 },
    { name: "Front Roll", stock: 75 },
  ];

  assert.equal(
    deductPpfRollUsages(rolls, [{ rollName: "Front Roll", rollUsed: 20 }]),
    false,
  );
  assert.deepEqual(rolls.map((roll) => roll.stock), [50, 75]);
});
