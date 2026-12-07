import { addMonths, differenceInDays, parseISO } from "date-fns";
import type { WarrantyFollowUp } from "@shared/schema";

export type WarrantyCheckupUrgency =
  | "overdue"
  | "soon"
  | "upcoming"
  | "future"
  | "done"
  | "no-warranty";

export function getWarrantyCheckupWindow(serviceDate: string, warrantyPeriod: string) {
  try {
    if (!String(warrantyPeriod || "").trim()) return null;
    const period = String(warrantyPeriod).toLowerCase();
    const amount = Number.parseInt(period.match(/(\d+)/)?.[1] || "12", 10);
    const months = period.includes("year")
      ? amount * 12
      : period.includes("month")
        ? amount
        : 12;
    const start = parseISO(serviceDate);
    if (Number.isNaN(start.getTime())) return null;
    return {
      windowStart: addMonths(start, Math.floor(months * 0.65)),
      windowEnd: addMonths(start, Math.floor(months * 0.95)),
      expiryDate: addMonths(start, months),
    };
  } catch {
    return null;
  }
}

export function getWarrantyCheckupUrgency(
  serviceDate: string,
  warrantyPeriod: string,
  followUp?: WarrantyFollowUp,
  today: Date = new Date(),
): WarrantyCheckupUrgency {
  if (!String(warrantyPeriod || "").trim()) return "no-warranty";
  const bothDone = followUp?.checkupStatus === "done" &&
    (followUp.topupStatus === "done" || followUp.topupStatus === "not_applicable");
  if (bothDone) return "done";

  const window = getWarrantyCheckupWindow(serviceDate, warrantyPeriod);
  if (!window) return "upcoming";
  const daysToStart = differenceInDays(window.windowStart, today);
  const daysToEnd = differenceInDays(window.windowEnd, today);
  if (daysToEnd < 0) return "overdue";
  if (daysToStart <= 0) return "soon";
  if (daysToStart <= 30) return "upcoming";
  return "future";
}
