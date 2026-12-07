import assert from "node:assert/strict";
import test from "node:test";
import { format } from "date-fns";
import {
  getWarrantyCheckupUrgency,
  getWarrantyCheckupWindow,
} from "./warranty-checkup";

test("warranty checkup window uses the existing warranty-term schedule", () => {
  const window = getWarrantyCheckupWindow("2025-01-01", "2 Years");
  assert.ok(window);
  assert.equal(format(window.windowStart, "yyyy-MM-dd"), "2026-04-01");
  assert.equal(format(window.windowEnd, "yyyy-MM-dd"), "2026-11-01");
  assert.equal(format(window.expiryDate, "yyyy-MM-dd"), "2027-01-01");
});

test("warranty checkup status reflects completion, due windows, and expiry", () => {
  assert.equal(getWarrantyCheckupUrgency("2025-01-01", "2 Years", undefined, new Date("2025-02-01")), "future");
  assert.equal(getWarrantyCheckupUrgency("2025-01-01", "2 Years", undefined, new Date("2026-06-01")), "soon");
  assert.equal(getWarrantyCheckupUrgency("2025-01-01", "2 Years", undefined, new Date("2026-12-01")), "overdue");
  assert.equal(getWarrantyCheckupUrgency("2025-01-01", "2 Years", {
    checkupStatus: "done",
    topupStatus: "not_applicable",
  } as any, new Date("2026-12-01")), "done");
});
