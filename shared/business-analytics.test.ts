import test from "node:test";
import assert from "node:assert/strict";
import {
  filterAnalyticsInvoices,
  filterAnalyticsJobCards,
  getAppointmentSummary,
  getExpenseCoverage,
  getInquirySummary,
  getInvoiceBalance,
  getPaymentStatusCounts,
  getQuotationBusinessSummary,
  getTechnicianPerformance,
  getTopCustomerRows,
  isInAnalyticsDateRange,
  sumCollectionsByPaymentDate,
} from "./business-analytics";

const range = { from: "2026-11-01", to: "2026-11-30" };

test("date ranges include both endpoints and reject invalid dates", () => {
  assert.equal(isInAnalyticsDateRange("2026-11-01T08:00:00.000Z", range), true);
  assert.equal(isInAnalyticsDateRange("2026-11-30", range), true);
  assert.equal(isInAnalyticsDateRange("2026-10-31", range), false);
  assert.equal(isInAnalyticsDateRange("not-a-date", range), false);
});

test("invoice filtering uses invoice business and invoice date", () => {
  const invoices = [
    { business: "Auto Gamma", date: "2026-11-03", totalAmount: 1000 },
    { business: "AGNX", date: "2026-11-03", totalAmount: 2000 },
    { business: "Auto Gamma", date: "2026-10-31", totalAmount: 3000 },
  ];
  assert.deepEqual(filterAnalyticsInvoices(invoices, range, "Auto Gamma"), [invoices[0]]);
  assert.deepEqual(filterAnalyticsInvoices(invoices, range, "All"), invoices.slice(0, 2));
});

test("collections follow payment dates, not invoice dates", () => {
  const invoices = [
    {
      business: "Auto Gamma",
      date: "2026-09-20",
      totalAmount: 5000,
      payments: [
        { amount: 1200, date: "2026-11-05" },
        { amount: 500, date: "2026-10-31" },
      ],
    },
    {
      business: "AGNX",
      date: "2026-11-05",
      totalAmount: 4000,
      payments: [{ amount: 900, date: "2026-11-06" }],
    },
  ];
  assert.equal(sumCollectionsByPaymentDate(invoices, range, "Auto Gamma"), 1200);
  assert.equal(sumCollectionsByPaymentDate(invoices, range, "All"), 2100);
  assert.equal(getInvoiceBalance(invoices[0]), 3300);
});

test("untagged historical expenses remain unassigned and never enter business totals", () => {
  const expenses = [
    { business: "Auto Gamma", date: "2026-11-02", price: 400 },
    { business: "AGNX", date: "2026-11-03", price: 250 },
    { date: "2026-11-04", price: 700 },
    { business: "invalid", date: "2026-11-05", price: 100 },
    { business: "AGNX", date: "2026-10-30", price: 500 },
  ];
  const all = getExpenseCoverage(expenses, range, "All");
  assert.deepEqual(all.totals, { "Auto Gamma": 400, AGNX: 250, Unassigned: 800 });
  assert.equal(all.taggedTotal, 650);
  assert.equal(all.unassignedTotal, 800);

  const gamma = getExpenseCoverage(expenses, range, "Auto Gamma");
  assert.deepEqual(gamma.totals, { "Auto Gamma": 400, AGNX: 0, Unassigned: 800 });
  assert.equal(gamma.taggedTotal, 400);
});

test("job cards filter by assigned business, including mixed-business cards", () => {
  const jobs = [
    { date: "2026-11-02", status: "Completed", services: [{ business: "Auto Gamma" }] },
    { date: "2026-11-03", status: "Pending", accessories: [{ business: "AGNX" }] },
    { date: "2026-11-04", status: "In Progress", services: [{ business: "Auto Gamma" }, { business: "AGNX" }] },
    { date: "2026-11-05", status: "Completed", services: [{}] },
  ];
  assert.equal(filterAnalyticsJobCards(jobs, range, "Auto Gamma").length, 3);
  assert.equal(filterAnalyticsJobCards(jobs, range, "AGNX").length, 2);
  assert.equal(filterAnalyticsJobCards(jobs, range, "All").length, 4);
});

test("quotation conversion is attributed per business document", () => {
  const quotations = [
    {
      date: "2026-11-01",
      status: "converted",
      documents: [
        { business: "Auto Gamma", totalAmount: 1000 },
        { business: "AGNX", totalAmount: 500 },
      ],
    },
    { date: "2026-11-02", status: "draft", documents: [{ business: "Auto Gamma", totalAmount: 2000 }] },
  ];
  assert.deepEqual(getQuotationBusinessSummary(quotations, range, "Auto Gamma"), {
    quoteCount: 2, convertedCount: 1, quotedValue: 3000, convertedValue: 1000,
  });
  assert.deepEqual(getQuotationBusinessSummary(quotations, range, "AGNX"), {
    quoteCount: 1, convertedCount: 1, quotedValue: 500, convertedValue: 500,
  });
});

test("inquiry and appointment summaries remain company-wide", () => {
  assert.deepEqual(getInquirySummary([
    { createdAt: "2026-11-02T10:00:00.000Z", status: "FOLLOW_UP" },
    { createdAt: "2026-11-03", status: "CONVERTED", isConverted: true },
    { createdAt: "2026-10-31", status: "LOST" },
  ], range), { total: 2, converted: 1, new: 0, followUp: 1, lost: 0 });

  assert.deepEqual(getAppointmentSummary([
    { date: "2026-11-04", status: "DONE" },
    { date: "2026-11-05", status: "SCHEDULED" },
    { date: "2026-11-06", status: "CANCELLED" },
  ], range), { total: 3, scheduled: 1, done: 1, cancelled: 1 });
});

test("repeat customers use phone as identity and technician jobs are not double-counted", () => {
  const invoices = [
    { business: "Auto Gamma", jobCardId: "job-1", customerName: "Asha", phoneNumber: "9000000001", totalAmount: 1000, items: [{ technician: "Amin", price: 400, quantity: 1 }] },
    { business: "AGNX", jobCardId: "job-1", customerName: "Asha Nair", phoneNumber: "9000000001", totalAmount: 500, items: [{ technician: "Amin", price: 200, quantity: 2 }] },
    { business: "Auto Gamma", jobCardId: "job-2", customerName: "Ravi", phoneNumber: "9000000002", totalAmount: 300, items: [{ technician: "Rakesh", price: 300 }] },
  ];
  const customers = getTopCustomerRows(invoices);
  assert.equal(customers[0].invoiceCount, 2);
  assert.equal(customers[0].isRepeat, true);

  const technicians = getTechnicianPerformance(invoices);
  assert.deepEqual(technicians[0], { name: "Amin", billedValue: 800, billedLines: 2, invoicedJobs: 1 });
});

test("payment statuses count invoices rather than payment transactions", () => {
  assert.deepEqual(getPaymentStatusCounts([
    { totalAmount: 100, payments: [{ amount: 100 }] },
    { totalAmount: 100, payments: [{ amount: 25 }] },
    { totalAmount: 100, payments: [] },
  ]), { paid: 1, partial: 1, unpaid: 1 });
});
