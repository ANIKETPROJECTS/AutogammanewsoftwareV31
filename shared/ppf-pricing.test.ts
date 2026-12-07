import assert from "node:assert/strict";
import test from "node:test";
import { calculatePpfCharge } from "./ppf-pricing";

test("uses the configured package price for the first PPF", () => {
  assert.equal(calculatePpfCharge({ standardPrice: 65_000 }), 65_000);
});

test("uses the entered total instead of a full package price for an extra PPF", () => {
  assert.equal(
    calculatePpfCharge({ standardPrice: 100_000, customTotalPrice: 5_000 }),
    5_000,
  );
});

test("keeps touch-up and free wear-and-tear pricing rules", () => {
  assert.equal(
    calculatePpfCharge({ standardPrice: 100_000, touchupMode: true, touchupPrice: 1_500 }),
    1_500,
  );
  assert.equal(
    calculatePpfCharge({
      standardPrice: 100_000,
      customTotalPrice: 5_000,
      wearAndTearFree: true,
    }),
    0,
  );
});
