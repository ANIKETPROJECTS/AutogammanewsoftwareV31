export const PAYMENT_METHODS = [
  "Cash",
  "UPI / GPay",
  "GPay",
  "Phone Pay",
  "Bhim",
  "Card",
  "Bank Transfer",
] as const;

export const UPI_GPAY_PAYMENT_METHOD = "UPI / GPay";

export function normalizePaymentMethod(method: unknown): unknown {
  return typeof method === "string" && method.trim().toLowerCase() === "upi"
    ? UPI_GPAY_PAYMENT_METHOD
    : method;
}
