export type AnalyticsBusiness = "Auto Gamma" | "AGNX";
export type AnalyticsBusinessFilter = "All" | AnalyticsBusiness;

export interface AnalyticsDateRange {
  from: string;
  to: string;
}

export interface AnalyticsInvoice {
  business?: string;
  date?: string;
  totalAmount?: number;
  payments?: Array<{ amount?: number; date?: string }>;
  customerName?: string;
  phoneNumber?: string;
  jobCardId?: string;
  items?: Array<{
    type?: string;
    name?: string;
    price?: number;
    quantity?: number;
    technician?: string;
  }>;
}

export interface AnalyticsExpense {
  business?: string;
  date?: string;
  price?: number;
}

export interface AnalyticsJobCard {
  date?: string;
  status?: string;
  laborBusiness?: string;
  laborCharge?: number;
  services?: Array<{ business?: string }>;
  ppfs?: Array<{ business?: string }>;
  accessories?: Array<{ business?: string }>;
  paintingDenting?: Array<{ business?: string }>;
  complimentaryItems?: Array<{ business?: string }>;
}

export interface AnalyticsQuotation {
  date?: string;
  status?: string;
  documents?: Array<{ business?: string; totalAmount?: number }>;
}

export interface AnalyticsInquiry {
  createdAt?: string;
  status?: string;
  isConverted?: boolean;
}

export interface AnalyticsAppointment {
  date?: string;
  status?: string;
}

function dateKey(value: unknown): string {
  return String(value || "").slice(0, 10);
}

export function isInAnalyticsDateRange(value: unknown, range: AnalyticsDateRange): boolean {
  const key = dateKey(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
  return (!range.from || key >= range.from) && (!range.to || key <= range.to);
}

function matchesBusiness(value: unknown, business: AnalyticsBusinessFilter): boolean {
  return business === "All" || value === business;
}

function amount(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function filterAnalyticsInvoices<T extends AnalyticsInvoice>(
  invoices: T[],
  range: AnalyticsDateRange,
  business: AnalyticsBusinessFilter,
): T[] {
  return invoices.filter(invoice =>
    isInAnalyticsDateRange(invoice.date, range) && matchesBusiness(invoice.business, business),
  );
}

export function sumInvoicePayments(invoices: AnalyticsInvoice[]): number {
  return invoices.reduce(
    (total, invoice) => total + (invoice.payments || []).reduce((paid, payment) => paid + amount(payment.amount), 0),
    0,
  );
}

export function sumCollectionsByPaymentDate(
  invoices: AnalyticsInvoice[],
  range: AnalyticsDateRange,
  business: AnalyticsBusinessFilter,
): number {
  return invoices.reduce((total, invoice) => {
    if (!matchesBusiness(invoice.business, business)) return total;
    const collected = (invoice.payments || []).reduce((paid, payment) => (
      isInAnalyticsDateRange(payment.date, range) ? paid + amount(payment.amount) : paid
    ), 0);
    return total + collected;
  }, 0);
}

export function getInvoiceBalance(invoice: AnalyticsInvoice): number {
  return Math.max(0, amount(invoice.totalAmount) - sumInvoicePayments([invoice]));
}

export function getExpenseCoverage(
  expenses: AnalyticsExpense[],
  range: AnalyticsDateRange,
  business: AnalyticsBusinessFilter,
) {
  const totals = { "Auto Gamma": 0, AGNX: 0, Unassigned: 0 };
  const counts = { "Auto Gamma": 0, AGNX: 0, Unassigned: 0 };

  expenses.forEach(expense => {
    if (!isInAnalyticsDateRange(expense.date, range)) return;
    const expenseBusiness = expense.business === "Auto Gamma" || expense.business === "AGNX"
      ? expense.business
      : "Unassigned";
    if (business !== "All" && expenseBusiness !== business && expenseBusiness !== "Unassigned") return;
    totals[expenseBusiness] += amount(expense.price);
    counts[expenseBusiness] += 1;
  });

  const taggedTotal = business === "All"
    ? totals["Auto Gamma"] + totals.AGNX
    : totals[business];
  return {
    totals,
    counts,
    taggedTotal,
    unassignedTotal: totals.Unassigned,
    unassignedCount: counts.Unassigned,
  };
}

function hasBusinessItems(job: AnalyticsJobCard, business: AnalyticsBusiness): boolean {
  const businessOf = (item: { business?: string }) => item.business || "Auto Gamma";
  return [
    ...(job.services || []),
    ...(job.ppfs || []),
    ...(job.accessories || []),
    ...(job.paintingDenting || []),
    ...(job.complimentaryItems || []),
  ].some(item => businessOf(item) === business)
    || (amount(job.laborCharge) > 0 && (job.laborBusiness || "Auto Gamma") === business);
}

export function filterAnalyticsJobCards<T extends AnalyticsJobCard>(
  jobCards: T[],
  range: AnalyticsDateRange,
  business: AnalyticsBusinessFilter,
): T[] {
  return jobCards.filter(job =>
    isInAnalyticsDateRange(job.date, range)
    && (business === "All" || hasBusinessItems(job, business)),
  );
}

export function getQuotationBusinessSummary(
  quotations: AnalyticsQuotation[],
  range: AnalyticsDateRange,
  business: AnalyticsBusinessFilter,
) {
  const summary = {
    quoteCount: 0,
    convertedCount: 0,
    quotedValue: 0,
    convertedValue: 0,
  };
  quotations.forEach(quotation => {
    if (!isInAnalyticsDateRange(quotation.date, range)) return;
    (quotation.documents || []).forEach(document => {
      if (!matchesBusiness(document.business, business)) return;
      summary.quoteCount += 1;
      summary.quotedValue += amount(document.totalAmount);
      if (quotation.status === "converted") {
        summary.convertedCount += 1;
        summary.convertedValue += amount(document.totalAmount);
      }
    });
  });
  return summary;
}

export function getInquirySummary(inquiries: AnalyticsInquiry[], range: AnalyticsDateRange) {
  const summary: Record<string, number> = {
    total: 0,
    converted: 0,
    new: 0,
    followUp: 0,
    lost: 0,
  };
  inquiries.forEach(inquiry => {
    if (!isInAnalyticsDateRange(inquiry.createdAt, range)) return;
    summary.total += 1;
    if (inquiry.isConverted || inquiry.status === "CONVERTED") summary.converted += 1;
    if (inquiry.status === "NEW") summary.new += 1;
    if (inquiry.status === "FOLLOW_UP") summary.followUp += 1;
    if (inquiry.status === "LOST") summary.lost += 1;
  });
  return summary;
}

export function getAppointmentSummary(appointments: AnalyticsAppointment[], range: AnalyticsDateRange) {
  const summary: Record<string, number> = {
    total: 0,
    scheduled: 0,
    done: 0,
    cancelled: 0,
  };
  appointments.forEach(appointment => {
    if (!isInAnalyticsDateRange(appointment.date, range)) return;
    summary.total += 1;
    if (appointment.status === "SCHEDULED") summary.scheduled += 1;
    if (appointment.status === "DONE") summary.done += 1;
    if (appointment.status === "CANCELLED") summary.cancelled += 1;
  });
  return summary;
}

export function getTopCustomerRows(invoices: AnalyticsInvoice[], limit = 10) {
  const customers = new Map<string, {
    name: string;
    phone: string;
    revenue: number;
    invoiceCount: number;
  }>();

  invoices.forEach(invoice => {
    const phone = String(invoice.phoneNumber || "").trim();
    const name = String(invoice.customerName || "Unknown").trim() || "Unknown";
    const key = phone || name.toLowerCase();
    const current = customers.get(key) || { name, phone, revenue: 0, invoiceCount: 0 };
    current.revenue += amount(invoice.totalAmount);
    current.invoiceCount += 1;
    customers.set(key, current);
  });

  return Array.from(customers.values())
    .sort((left, right) => right.revenue - left.revenue)
    .slice(0, Math.max(0, limit))
    .map(customer => ({ ...customer, isRepeat: customer.invoiceCount > 1 }));
}

export function getTechnicianPerformance(invoices: AnalyticsInvoice[]) {
  const byTechnician = new Map<string, {
    revenue: number;
    billedLines: number;
    jobCardIds: Set<string>;
  }>();

  invoices.forEach(invoice => {
    (invoice.items || []).forEach(item => {
      const name = String(item.technician || "").trim();
      if (!name) return;
      const row = byTechnician.get(name) || { revenue: 0, billedLines: 0, jobCardIds: new Set<string>() };
      row.revenue += amount(item.price) * (amount(item.quantity) || 1);
      row.billedLines += 1;
      if (invoice.jobCardId) row.jobCardIds.add(invoice.jobCardId);
      byTechnician.set(name, row);
    });
  });

  return Array.from(byTechnician.entries())
    .map(([name, row]) => ({
      name,
      billedValue: row.revenue,
      billedLines: row.billedLines,
      invoicedJobs: row.jobCardIds.size,
    }))
    .sort((left, right) => right.billedValue - left.billedValue);
}

export function getPaymentStatusCounts(invoices: AnalyticsInvoice[]) {
  return invoices.reduce((counts, invoice) => {
    const paid = sumInvoicePayments([invoice]);
    const total = amount(invoice.totalAmount);
    if (paid >= total) counts.paid += 1;
    else if (paid > 0) counts.partial += 1;
    else counts.unpaid += 1;
    return counts;
  }, { paid: 0, partial: 0, unpaid: 0 });
}
