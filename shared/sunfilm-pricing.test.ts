import test from "node:test";
import assert from "node:assert/strict";
import {
  sunfilmSectionsConflict,
  sunfilmSectionsTotal,
} from "./sunfilm-pricing";
import { accessoryMasterSchema } from "./schema";

const option = (id: string, coverage: "front-left" | "front-right" | "back-left" | "back-right" | "front" | "back" | "all" | "custom", price = 0) => ({
  id,
  name: id,
  coverage,
  price,
});

test("Sunfilm section pricing blocks overlapping Front, Back, and All choices", () => {
  assert.equal(sunfilmSectionsConflict([option("front", "front")], option("left", "front-left")), true);
  assert.equal(sunfilmSectionsConflict([option("back", "back")], option("right", "back-right")), true);
  assert.equal(sunfilmSectionsConflict([option("all", "all")], option("rear", "back-left")), true);
});

test("Sunfilm left and right sections can be selected together", () => {
  assert.equal(sunfilmSectionsConflict(
    [option("left", "front-left")],
    option("right", "front-right"),
  ), false);
});

test("custom Sunfilm sections are independent and their prices add", () => {
  const selected = [option("roof", "custom", 500), option("quarter", "custom", 750)];
  assert.equal(sunfilmSectionsConflict(selected.slice(0, 1), selected[1]), false);
  assert.equal(sunfilmSectionsTotal(selected), 1250);
});

test("Sunfilm section labels, coverage, and prices parse as accessory master data", () => {
  const accessory = accessoryMasterSchema.parse({
    category: "Sunfilm",
    name: "Garware Icecool",
    quantity: 4,
    price: 7500,
    sunfilmOptions: [option("front-left", "front-left", 1800)],
  });
  assert.equal(accessory.sunfilmOptions[0].name, "front-left");
  assert.equal(accessory.sunfilmOptions[0].price, 1800);
});
