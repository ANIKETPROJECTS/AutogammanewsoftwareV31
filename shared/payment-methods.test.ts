import assert from "node:assert/strict";
import test from "node:test";
import {
  normalizePaymentMethod,
  PAYMENT_METHODS,
  UPI_GPAY_PAYMENT_METHOD,
} from "./payment-methods";

test("payment options replace standalone UPI with UPI / GPay", () => {
  assert.ok(PAYMENT_METHODS.includes(UPI_GPAY_PAYMENT_METHOD));
  assert.ok(!PAYMENT_METHODS.some((method) => method.toLowerCase() === "upi"));
  assert.ok(PAYMENT_METHODS.includes("GPay"));
});

test("legacy UPI method values normalize while other methods stay unchanged", () => {
  assert.equal(normalizePaymentMethod("UPI"), UPI_GPAY_PAYMENT_METHOD);
  assert.equal(normalizePaymentMethod(" upi "), UPI_GPAY_PAYMENT_METHOD);
  assert.equal(normalizePaymentMethod("GPay"), "GPay");
  assert.equal(normalizePaymentMethod("Cash"), "Cash");
});
