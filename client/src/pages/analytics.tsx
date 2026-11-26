import { Layout } from "@/components/layout/layout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useQuery } from "@tanstack/react-query";
import {
  Appointment,
  Expense,
  Inquiry,
  Invoice,
  JobCard,
  Quotation,
  ResellOrder,
  VendorPurchase,
} from "@shared/schema";
import {
  AnalyticsBusiness,
  AnalyticsBusinessFilter,
  AnalyticsDateRange,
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
  sumInvoicePayments,
} from "@shared/business-analytics";
import { getVendorPurchaseRecordSubtotal } from "@shared/vendor-purchase-pricing";
import {
  Activity,
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  BarChart2,
  CalendarDays,
  CircleDollarSign,
  ClipboardList,
  FileText,
  Package,
  Receipt,
  Target,
  TrendingUp,
  Users,
  Wallet,
  Wrench,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { eachMonthOfInterval, format, parseISO, startOfMonth, subMonths } from "date-fns";
import { useMemo, useState } from "react";

type Period = "3m" | "6m" | "12m" | "all" | "custom";
type DashboardTab = "overview" | "sales" | "operations" | "costs";

const BUSINESSES: AnalyticsBusiness[] = ["Auto Gamma", "AGNX"];
const BUSINESS_COLORS: Record<AnalyticsBusiness, string> = {
  "Auto Gamma": "#D92632",
  AGNX: "#42758A",
};
const STATUS_COLORS: Record<string, string> = {
  Completed: "#198754",
  "In Progress": "#D28B16",
  Pending: "#64748B",
  Cancelled: "#9CA3AF",
  paid: "#198754",
  partial: "#D28B16",
  unpaid: "#D92632",
  draft: "#64748B",
  converted: "#198754",
};

function localDateString(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function dateRangeFor(period: Period): AnalyticsDateRange {
  const today = new Date();
  if (period === "all") return { from: "", to: "" };
  const months = period === "3m" ? 2 : period === "6m" ? 5 : 11;
  return {
    from: localDateString(startOfMonth(subMonths(today, months))),
    to: localDateString(today),
  };
}

function formatINR(value: number) {
  return `₹${Math.round(Number.isFinite(value) ? value : 0).toLocaleString("en-IN")}`;
}

function formatCompactINR(value: number) {
  const amount = Number.isFinite(value) ? value : 0;
  if (Math.abs(amount) >= 1_00_00_000) return `₹${(amount / 1_00_00_000).toFixed(1)} Cr`;
  if (Math.abs(amount) >= 1_00_000) return `₹${(amount / 1_00_000).toFixed(1)} L`;
  if (Math.abs(amount) >= 1000) return `₹${(amount / 1000).toFixed(1)} K`;
  return formatINR(amount);
}

function formatPeriodLabel(range: AnalyticsDateRange) {
  if (!range.from && !range.to) return "All recorded dates";
  if (!range.from) return `Through ${range.to}`;
  if (!range.to) return `From ${range.from}`;
  return `${format(parseISO(range.from), "dd MMM yyyy")} – ${format(parseISO(range.to), "dd MMM yyyy")}`;
}

function amount(value: unknown) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function getExpenseBusiness(expense: Expense): "Auto Gamma" | "AGNX" | "Unassigned" {
  return expense.business === "Auto Gamma" || expense.business === "AGNX" ? expense.business : "Unassigned";
}

function ChartTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3 text-sm shadow-lg">
      {label && <p className="mb-1 font-semibold text-slate-800">{label}</p>}
      {payload.map((entry: any, index: number) => (
        <p key={`${entry.name}-${index}`} className="flex items-center justify-between gap-6" style={{ color: entry.color || entry.fill }}>
          <span>{entry.name}</span>
          <strong>{typeof entry.value === "number" ? formatINR(entry.value) : entry.value}</strong>
        </p>
      ))}
    </div>
  );
}

function MetricCard({
  label,
  value,
  detail,
  icon: Icon,
  tone = "red",
}: {
  label: string;
  value: string;
  detail: string;
  icon: typeof TrendingUp;
  tone?: "red" | "green" | "amber" | "blue";
}) {
  const tones = {
    red: "bg-rose-50 text-rose-700",
    green: "bg-emerald-50 text-emerald-700",
    amber: "bg-amber-50 text-amber-700",
    blue: "bg-sky-50 text-sky-700",
  };
  return (
    <Card className="border-slate-200 shadow-sm">
      <CardContent className="p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
            <p className="mt-2 text-xl font-bold leading-tight text-slate-950 sm:text-2xl">{value}</p>
            <p className="mt-1 text-xs leading-5 text-slate-500">{detail}</p>
          </div>
          <span className={`rounded-xl p-2 ${tones[tone]}`}><Icon className="h-4 w-4" /></span>
        </div>
      </CardContent>
    </Card>
  );
}

function SectionCard({
  title,
  subtitle,
  icon: Icon,
  children,
  className = "",
}: {
  title: string;
  subtitle?: string;
  icon: typeof TrendingUp;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Card className={`min-w-0 border-slate-200 shadow-sm ${className}`}>
      <CardHeader className="space-y-1 pb-2">
        <CardTitle className="flex items-center gap-2 text-base font-semibold text-slate-900">
          <Icon className="h-4 w-4 text-primary" />
          {title}
        </CardTitle>
        {subtitle && <p className="text-xs leading-5 text-slate-500">{subtitle}</p>}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

function EmptyMessage({ children }: { children: React.ReactNode }) {
  return <div className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center text-sm text-slate-500">{children}</div>;
}

function UnavailableMessage({ source }: { source: string }) {
  return <div role="status" className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">{source} could not be loaded, so this panel is not showing a zero-value result.</div>;
}

function StatusRows({ values }: { values: Record<string, number> }) {
  const entries = Object.entries(values);
  if (!entries.length) return <EmptyMessage>No records in this period.</EmptyMessage>;
  const total = entries.reduce((sum, [, count]) => sum + count, 0);
  return (
    <div className="space-y-3">
      {entries.map(([name, count]) => (
        <div key={name}>
          <div className="mb-1 flex items-center justify-between gap-3 text-sm">
            <span className="text-slate-700">{name}</span>
            <span className="font-semibold text-slate-900">{count} <span className="font-normal text-slate-500">({total ? Math.round(count / total * 100) : 0}%)</span></span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full" style={{ width: `${total ? count / total * 100 : 0}%`, backgroundColor: STATUS_COLORS[name] || "#64748B" }} />
          </div>
        </div>
      ))}
      <div className="border-t pt-2 text-xs text-slate-500">{total} records</div>
    </div>
  );
}

export default function AnalyticsPage() {
  const [period, setPeriod] = useState<Period>("12m");
  const [dateRange, setDateRange] = useState<AnalyticsDateRange>(() => dateRangeFor("12m"));
  const [business, setBusiness] = useState<AnalyticsBusinessFilter>("All");
  const [activeTab, setActiveTab] = useState<DashboardTab>("overview");

  const { data: invoices = [], isLoading: invoicesLoading, isError: invoicesError, refetch: refetchInvoices } =
    useQuery<Invoice[]>({ queryKey: ["/api/invoices"] });
  const { data: expenses = [], isLoading: expensesLoading, isError: expensesError, refetch: refetchExpenses } =
    useQuery<Expense[]>({ queryKey: ["/api/expenses"] });
  const { data: jobCards = [], isLoading: jobsLoading, isError: jobsError, refetch: refetchJobs } =
    useQuery<JobCard[]>({ queryKey: ["/api/job-cards"] });
  const { data: vendorPurchases = [], isLoading: purchasesLoading, isError: purchasesError } =
    useQuery<VendorPurchase[]>({ queryKey: ["/api/vendor-purchases"] });
  const { data: appointments = [], isLoading: appointmentsLoading, isError: appointmentsError } =
    useQuery<Appointment[]>({ queryKey: ["/api/appointments"] });
  const { data: inquiries = [], isLoading: inquiriesLoading, isError: inquiriesError } =
    useQuery<Inquiry[]>({ queryKey: ["/api/inquiries"] });
  const { data: quotations = [], isLoading: quotationsLoading, isError: quotationsError } =
    useQuery<Quotation[]>({ queryKey: ["/api/quotations"] });
  const { data: resellOrders = [], isLoading: resellLoading, isError: resellError } =
    useQuery<ResellOrder[]>({ queryKey: ["/api/resell"] });

  const isLoading = invoicesLoading || expensesLoading || jobsLoading || purchasesLoading
    || appointmentsLoading || inquiriesLoading || quotationsLoading || resellLoading;
  const hasCoreError = invoicesError || expensesError || jobsError;
  const unavailableSources = [
    purchasesError && "vendor purchases",
    appointmentsError && "appointments",
    inquiriesError && "inquiries",
    quotationsError && "quotations",
    resellError && "resell orders",
  ].filter(Boolean);
  const currentInvoices = useMemo(
    () => filterAnalyticsInvoices(invoices, dateRange, business),
    [invoices, dateRange, business],
  );
  const currentInvoicesAllBusinesses = useMemo(
    () => filterAnalyticsInvoices(invoices, dateRange, "All"),
    [invoices, dateRange],
  );
  const jobCardsInPeriod = useMemo(
    () => filterAnalyticsJobCards(jobCards, dateRange, business),
    [jobCards, dateRange, business],
  );
  const expenseCoverage = useMemo(
    () => getExpenseCoverage(expenses, dateRange, business),
    [expenses, dateRange, business],
  );
  const currentExpenses = useMemo(
    () => expenses.filter(expense =>
      isInAnalyticsDateRange(expense.date, dateRange)
      && (business === "All" || getExpenseBusiness(expense) === business || getExpenseBusiness(expense) === "Unassigned"),
    ),
    [expenses, dateRange, business],
  );
  const currentPurchases = useMemo(
    () => vendorPurchases.filter(purchase => isInAnalyticsDateRange(purchase.purchaseDate, dateRange)),
    [vendorPurchases, dateRange],
  );
  const currentQuotations = useMemo(
    () => getQuotationBusinessSummary(quotations, dateRange, business),
    [quotations, dateRange, business],
  );
  const inquirySummary = useMemo(() => getInquirySummary(inquiries, dateRange), [inquiries, dateRange]);
  const appointmentSummary = useMemo(() => getAppointmentSummary(appointments, dateRange), [appointments, dateRange]);
  const customerRows = useMemo(() => getTopCustomerRows(currentInvoices), [currentInvoices]);
  const technicianRows = useMemo(() => getTechnicianPerformance(currentInvoices), [currentInvoices]);
  const paymentStatus = useMemo(() => getPaymentStatusCounts(currentInvoices), [currentInvoices]);

  const revenue = currentInvoices.reduce((total, invoice) => total + amount(invoice.totalAmount), 0);
  const collections = sumCollectionsByPaymentDate(invoices, dateRange, business);
  const outstanding = currentInvoices.reduce((total, invoice) => total + getInvoiceBalance(invoice), 0);
  const averageInvoice = currentInvoices.length ? revenue / currentInvoices.length : 0;
  const inventoryPurchaseValue = currentPurchases.reduce((total, purchase) => (
    total + getVendorPurchaseRecordSubtotal(purchase)
  ), 0);
  const resellInPeriod = resellOrders.filter(order => isInAnalyticsDateRange(order.date, dateRange));
  const resellValue = resellInPeriod.reduce((total, order) => total + amount(order.grandTotal || order.totalAmount), 0);

  const businessComparison = useMemo(() => BUSINESSES.map(name => {
    const businessInvoices = filterAnalyticsInvoices(invoices, dateRange, name);
    const businessExpenseCoverage = getExpenseCoverage(expenses, dateRange, name);
    return {
      business: name,
      revenue: businessInvoices.reduce((total, invoice) => total + amount(invoice.totalAmount), 0),
      collected: sumCollectionsByPaymentDate(invoices, dateRange, name),
      outstanding: businessInvoices.reduce((total, invoice) => total + getInvoiceBalance(invoice), 0),
      expenses: businessExpenseCoverage.taggedTotal,
      invoiceCount: businessInvoices.length,
    };
  }), [invoices, expenses, dateRange]);

  const itemMix = useMemo(() => {
    const byType = new Map<string, number>();
    currentInvoices.forEach(invoice => {
      (invoice.items || []).forEach(item => {
        const itemType = item.type || "Other";
        const quantity = item.quantity == null ? 1 : amount(item.quantity);
        byType.set(itemType, (byType.get(itemType) || 0) + amount(item.price) * quantity);
      });
    });
    return Array.from(byType.entries()).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  }, [currentInvoices]);

  const jobStatusCounts = useMemo(() => jobCardsInPeriod.reduce<Record<string, number>>((counts, job) => {
    const status = job.status || "Unknown";
    counts[status] = (counts[status] || 0) + 1;
    return counts;
  }, {}), [jobCardsInPeriod]);

  const expenseByName = useMemo(() => {
    const totals = new Map<string, number>();
    currentExpenses.forEach(expense => {
      const name = expense.name || "Unnamed expense";
      totals.set(name, (totals.get(name) || 0) + amount(expense.price));
    });
    return Array.from(totals.entries()).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 8);
  }, [currentExpenses]);

  const vendorRows = useMemo(() => {
    const totals = new Map<string, number>();
    currentPurchases.forEach(purchase => {
      const name = purchase.vendorName || "Unknown vendor";
      totals.set(name, (totals.get(name) || 0) + getVendorPurchaseRecordSubtotal(purchase));
    });
    return Array.from(totals.entries()).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 8);
  }, [currentPurchases]);

  const trend = useMemo(() => {
    const allDates = [
      ...invoices.map(invoice => invoice.date || ""),
      ...expenses.map(expense => expense.date || ""),
    ].filter(value => /^\d{4}-\d{2}-\d{2}/.test(value));
    const currentEnd = dateRange.to ? parseISO(dateRange.to) : new Date();
    const firstDate = dateRange.from
      ? parseISO(dateRange.from)
      : allDates.length
        ? parseISO(allDates.sort()[0].slice(0, 10))
        : currentEnd;
    const lowerBound = subMonths(startOfMonth(currentEnd), 23);
    const visibleStart = firstDate > lowerBound ? startOfMonth(firstDate) : lowerBound;
    const capped = firstDate < lowerBound;
    const monthDates = eachMonthOfInterval({
      start: visibleStart,
      end: startOfMonth(currentEnd < visibleStart ? visibleStart : currentEnd),
    });
    const buckets = new Map(monthDates.map(date => [format(date, "yyyy-MM"), {
      month: format(date, "MMM yy"),
      "Auto Gamma": 0,
      AGNX: 0,
      "Tagged expenses": 0,
      Unassigned: 0,
    }]));

    currentInvoicesAllBusinesses.forEach(invoice => {
      const key = String(invoice.date || "").slice(0, 7);
      const bucket = buckets.get(key);
      if (!bucket || (business !== "All" && invoice.business !== business)) return;
      if (invoice.business === "Auto Gamma" || invoice.business === "AGNX") {
        bucket[invoice.business] += amount(invoice.totalAmount);
      }
    });
    expenses.filter(expense => isInAnalyticsDateRange(expense.date, dateRange)).forEach(expense => {
      const key = String(expense.date || "").slice(0, 7);
      const bucket = buckets.get(key);
      if (!bucket) return;
      const expenseBusiness = getExpenseBusiness(expense);
      if (expenseBusiness === "Unassigned") bucket.Unassigned += amount(expense.price);
      else if (business === "All" || expenseBusiness === business) bucket["Tagged expenses"] += amount(expense.price);
    });
    return { rows: Array.from(buckets.values()), capped };
  }, [invoices, expenses, currentInvoicesAllBusinesses, dateRange, business]);

  const periodLabel = formatPeriodLabel(dateRange);
  const selectedBusinessLabel = business === "All" ? "Both businesses" : business;
  const isRangeValid = !dateRange.from || !dateRange.to || dateRange.from <= dateRange.to;

  const setQuickPeriod = (nextPeriod: Exclude<Period, "custom">) => {
    setPeriod(nextPeriod);
    setDateRange(dateRangeFor(nextPeriod));
  };

  if (isLoading) {
    return (
      <Layout>
        <div className="flex min-h-72 items-center justify-center">
          <p className="text-sm text-slate-500">Loading business analytics…</p>
        </div>
      </Layout>
    );
  }

  if (hasCoreError) {
    return (
      <Layout>
        <div className="mx-auto max-w-2xl py-16 text-center">
          <AlertTriangle className="mx-auto h-8 w-8 text-amber-600" />
          <h1 className="mt-4 text-xl font-bold text-slate-900">Some core records could not be loaded</h1>
          <p className="mt-2 text-sm text-slate-600">Analytics needs invoices, expenses, job cards, and vendor purchases. Retry those data sources before relying on these totals.</p>
          <Button className="mt-5" onClick={() => { void refetchInvoices(); void refetchExpenses(); void refetchJobs(); }}>Retry core data</Button>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="mx-auto max-w-[1440px] space-y-5 pb-10">
        <header className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
          <div>
            <div className="flex items-center gap-2 text-primary">
              <BarChart2 className="h-5 w-5" />
              <span className="text-xs font-bold uppercase tracking-[0.16em]">Business intelligence</span>
            </div>
            <h1 className="mt-1 text-2xl font-bold text-slate-950 sm:text-3xl">Analytics</h1>
            <p className="mt-1 max-w-2xl text-sm text-slate-500">A detailed view of sales, cash collection, operations, and cost coverage for Auto Gamma and AGNX.</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm" aria-label="Business filter">
              {(["All", ...BUSINESSES] as AnalyticsBusinessFilter[]).map(option => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setBusiness(option)}
                  className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors sm:text-sm ${business === option ? "bg-primary text-white" : "text-slate-600 hover:bg-slate-100"}`}
                  aria-pressed={business === option}
                >
                  {option === "All" ? "All businesses" : option}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <CalendarDays className="hidden h-4 w-4 text-slate-400 sm:block" />
              <Input
                aria-label="From date"
                type="date"
                value={dateRange.from}
                onChange={event => { setPeriod("custom"); setDateRange(current => ({ ...current, from: event.target.value })); }}
                className="h-10 w-[145px] bg-white text-xs"
              />
              <span className="text-slate-400">to</span>
              <Input
                aria-label="To date"
                type="date"
                value={dateRange.to}
                onChange={event => { setPeriod("custom"); setDateRange(current => ({ ...current, to: event.target.value })); }}
                className="h-10 w-[145px] bg-white text-xs"
              />
            </div>
          </div>
        </header>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
            {(["3m", "6m", "12m", "all"] as const).map(option => (
              <button
                key={option}
                type="button"
                onClick={() => setQuickPeriod(option)}
                aria-pressed={period === option}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${period === option ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}
              >
                {option === "all" ? "All time" : `${option.slice(0, -1)} ${option.endsWith("m") ? "months" : "month"}`}
              </button>
            ))}
          </div>
          <p className="text-xs text-slate-500">{selectedBusinessLabel} · {periodLabel}</p>
        </div>
        {!isRangeValid && (
          <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            The start date must be on or before the end date. Adjust the date range to view results.
          </div>
        )}
        {unavailableSources.length > 0 && (
          <div role="status" className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
            Some panels are unavailable because {unavailableSources.join(", ")} could not be loaded. Other available analytics can still be reviewed.
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <MetricCard label="Invoiced value" value={formatCompactINR(revenue)} detail={`${currentInvoices.length} invoice totals; GST included where charged`} icon={Receipt} tone="red" />
          <MetricCard label="Collected in period" value={formatCompactINR(collections)} detail="Payments dated within the selected range" icon={ArrowDownLeft} tone="green" />
          <MetricCard label="Outstanding balance" value={formatCompactINR(outstanding)} detail="Current balance on invoices issued in this period" icon={Wallet} tone="amber" />
          <MetricCard label="Tagged expenses" value={formatCompactINR(expenseCoverage.taggedTotal)} detail="Only expenses assigned to the selected business" icon={ArrowUpRight} tone="blue" />
          <MetricCard label="Unassigned expenses" value={formatCompactINR(expenseCoverage.unassignedTotal)} detail={`${expenseCoverage.unassignedCount} older or shared records`} icon={AlertTriangle} tone="amber" />
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-sm text-amber-950">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <p><strong>Cost coverage, not net profit.</strong> Unassigned expenses stay separate, and vendor inventory purchases are shown as stock spend—not deducted as cost of goods sold.</p>
          </div>
        </div>

        <Tabs value={activeTab} onValueChange={value => setActiveTab(value as DashboardTab)}>
          <TabsList className="grid h-auto w-full grid-cols-2 gap-1 bg-slate-100 p-1 sm:grid-cols-4">
            <TabsTrigger value="overview" className="py-2.5">Overview</TabsTrigger>
            <TabsTrigger value="sales" className="py-2.5">Sales & Customers</TabsTrigger>
            <TabsTrigger value="operations" className="py-2.5">Operations</TabsTrigger>
            <TabsTrigger value="costs" className="py-2.5">Costs & Coverage</TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.6fr_1fr]">
              <SectionCard
                title="Monthly invoice and expense volume"
                subtitle={`Invoice totals and assigned expense entries · ${business === "All" ? "split by business" : business}`}
                icon={TrendingUp}
              >
                {trend.rows.length ? (
                  <>
                    <div className="h-[300px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={trend.rows} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
                          <CartesianGrid stroke="#e9edf2" vertical={false} />
                          <XAxis dataKey="month" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                          <YAxis tickFormatter={formatCompactINR} tick={{ fontSize: 10 }} width={58} tickLine={false} axisLine={false} />
                          <Tooltip content={<ChartTooltip />} />
                          <Legend wrapperStyle={{ fontSize: 11, paddingTop: 8 }} />
                          {(business === "All" ? BUSINESSES : [business]).map(name => (
                            <Bar key={name} dataKey={name} name={`${name} invoiced`} fill={BUSINESS_COLORS[name]} radius={[4, 4, 0, 0]} maxBarSize={30} />
                          ))}
                          <Bar dataKey="Tagged expenses" fill="#4B8E70" radius={[4, 4, 0, 0]} maxBarSize={30} />
                          <Bar dataKey="Unassigned" fill="#E4A14A" radius={[4, 4, 0, 0]} maxBarSize={30} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                    {trend.capped && <p className="mt-1 text-xs text-slate-500">The chart shows the latest 24 months; headline totals use the full selected period.</p>}
                  </>
                ) : <EmptyMessage>No invoice or expense records fall within this period.</EmptyMessage>}
              </SectionCard>

              <SectionCard
                title={business === "All" ? "Business comparison" : `${business} snapshot`}
                subtitle="Invoice totals, payment-date collections, and tagged expenses"
                icon={CircleDollarSign}
              >
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[560px] text-left text-sm">
                    <thead>
                      <tr className="border-b text-xs uppercase tracking-wide text-slate-500">
                        <th className="py-2 pr-3 font-semibold">Business</th>
                        <th className="py-2 pr-3 text-right font-semibold">Invoice total</th>
                        <th className="py-2 pr-3 text-right font-semibold">Collected</th>
                        <th className="py-2 text-right font-semibold">Due</th>
                        <th className="py-2 pl-3 text-right font-semibold">Tagged cost</th>
                      </tr>
                    </thead>
                    <tbody>
                      {businessComparison.filter(row => business === "All" || row.business === business).map(row => (
                        <tr key={row.business} className="border-b last:border-0">
                          <td className="py-3 pr-3 font-semibold text-slate-800">{row.business}<span className="block text-xs font-normal text-slate-500">{row.invoiceCount} invoices</span></td>
                          <td className="py-3 pr-3 text-right">{formatINR(row.revenue)}</td>
                          <td className="py-3 pr-3 text-right text-emerald-700">{formatINR(row.collected)}</td>
                          <td className="py-3 text-right text-amber-700">{formatINR(row.outstanding)}</td>
                          <td className="py-3 pl-3 text-right text-slate-700">{formatINR(row.expenses)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3 border-t pt-3">
                  <div><p className="text-xs text-slate-500">Average invoice</p><p className="mt-1 font-bold text-slate-900">{formatINR(averageInvoice)}</p></div>
                  <div><p className="text-xs text-slate-500">Tagged expenses</p><p className="mt-1 font-bold text-slate-900">{formatINR(expenseCoverage.taggedTotal)}</p></div>
                </div>
                {business === "All" && <p className="mt-3 text-xs text-slate-500">Unassigned costs are excluded from each business row and shown separately above.</p>}
              </SectionCard>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              <SectionCard title="Invoice payment status" subtitle="Count of invoices issued in the selected period" icon={FileText}>
                <StatusRows values={{ Paid: paymentStatus.paid, Partial: paymentStatus.partial, Unpaid: paymentStatus.unpaid }} />
              </SectionCard>
              <SectionCard title="Job-card flow" subtitle={`${business === "All" ? "All businesses" : business} · by job-card creation date`} icon={Wrench}>
                <StatusRows values={jobStatusCounts} />
              </SectionCard>
              <SectionCard title="Quotation progress" subtitle="Quotation documents attributed by business" icon={Target}>
                {quotationsError ? <UnavailableMessage source="Quotation data" /> : <div className="space-y-3">
                  <div className="flex justify-between text-sm"><span className="text-slate-600">Documents quoted</span><strong>{currentQuotations.quoteCount}</strong></div>
                  <div className="flex justify-between text-sm"><span className="text-slate-600">Converted</span><strong className="text-emerald-700">{currentQuotations.convertedCount}</strong></div>
                  <div className="flex justify-between text-sm"><span className="text-slate-600">Conversion rate</span><strong>{currentQuotations.quoteCount ? Math.round(currentQuotations.convertedCount / currentQuotations.quoteCount * 100) : 0}%</strong></div>
                  <div className="border-t pt-2 text-xs text-slate-500">Quoted value {formatINR(currentQuotations.quotedValue)} · not recognized as revenue</div>
                </div>}
              </SectionCard>
            </div>
          </TabsContent>

          <TabsContent value="sales" className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              <SectionCard title="Invoice value by item type" subtitle="Line-item value before invoice discounts and GST" icon={Receipt}>
                {itemMix.length ? (
                  <div className="h-[300px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={itemMix} layout="vertical" margin={{ top: 4, right: 20, left: 8, bottom: 4 }}>
                        <CartesianGrid stroke="#e9edf2" horizontal={false} />
                        <XAxis type="number" tickFormatter={formatCompactINR} tick={{ fontSize: 10 }} />
                        <YAxis type="category" dataKey="name" width={100} tick={{ fontSize: 11 }} />
                        <Tooltip content={<ChartTooltip />} />
                        <Bar dataKey="value" name="Line value" fill="#D92632" radius={[0, 5, 5, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : <EmptyMessage>No invoiced item details in this period.</EmptyMessage>}
              </SectionCard>
              <SectionCard title="Top customers" subtitle="Grouped by phone number; invoiced value for the selected business" icon={Users}>
                {customerRows.length ? (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[440px] text-left text-sm">
                      <thead><tr className="border-b text-xs uppercase text-slate-500"><th className="py-2 font-semibold">Customer</th><th className="py-2 text-right font-semibold">Invoices</th><th className="py-2 text-right font-semibold">Invoice value</th></tr></thead>
                      <tbody>
                        {customerRows.slice(0, 8).map((customer, index) => (
                          <tr key={`${customer.phone || customer.name}-${index}`} className="border-b last:border-0">
                            <td className="py-3 font-medium text-slate-800">{customer.name}<span className="block text-xs font-normal text-slate-500">{customer.phone || "No phone recorded"}</span></td>
                            <td className="py-3 text-right">{customer.invoiceCount}{customer.isRepeat && <Badge className="ml-1 bg-emerald-50 text-emerald-700 hover:bg-emerald-50">Repeat</Badge>}</td>
                            <td className="py-3 text-right font-semibold">{formatINR(customer.revenue)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : <EmptyMessage>No customer invoices in this period.</EmptyMessage>}
              </SectionCard>
            </div>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <SectionCard title="Quotation conversion by business" subtitle="A converted quotation is not counted as sales until an invoice exists" icon={Target}>
                {quotationsError ? <UnavailableMessage source="Quotation data" /> : <div className="space-y-4">
                  {(business === "All" ? BUSINESSES : [business]).map(name => {
                    const stats = getQuotationBusinessSummary(quotations, dateRange, name);
                    const rate = stats.quoteCount ? Math.round(stats.convertedCount / stats.quoteCount * 100) : 0;
                    return (
                      <div key={name}>
                        <div className="mb-1 flex items-center justify-between text-sm"><span className="font-semibold">{name}</span><span>{stats.convertedCount} / {stats.quoteCount} · {rate}%</span></div>
                        <div className="h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full" style={{ width: `${rate}%`, backgroundColor: BUSINESS_COLORS[name] }} /></div>
                        <p className="mt-1 text-xs text-slate-500">Quoted {formatINR(stats.quotedValue)} · converted quote value {formatINR(stats.convertedValue)}</p>
                      </div>
                    );
                  })}
                </div>}
              </SectionCard>
              <SectionCard title="Resell orders" subtitle="Separate from invoice totals; business is not recorded on these orders" icon={Package}>
                {resellError ? <UnavailableMessage source="Resell order data" /> : <>
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-500">Orders in period</p><p className="mt-1 text-xl font-bold">{resellInPeriod.length}</p></div>
                  <div className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-500">Recorded order value</p><p className="mt-1 text-xl font-bold">{formatCompactINR(resellValue)}</p></div>
                </div>
                <p className="mt-3 text-xs leading-5 text-slate-500">Resell records have no business attribution. They remain outside both business invoice totals to prevent accidental allocation or double counting.</p>
                </>}
              </SectionCard>
            </div>
          </TabsContent>

          <TabsContent value="operations" className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <SectionCard title="Job-card status" subtitle={`${jobCardsInPeriod.length} job cards · mixed-business cards appear under each assigned business`} icon={ClipboardList}>
                <StatusRows values={jobStatusCounts} />
              </SectionCard>
              <SectionCard title="Technician invoiced work" subtitle="Invoice-line value and distinct job cards; not a wage or profit measure" icon={Wrench}>
                {technicianRows.length ? (
                  <div className="space-y-3">
                    {technicianRows.slice(0, 8).map(row => (
                      <div key={row.name} className="flex items-center justify-between gap-3 border-b pb-2 last:border-0">
                        <div><p className="font-semibold text-slate-800">{row.name}</p><p className="text-xs text-slate-500">{row.invoicedJobs} invoiced jobs · {row.billedLines} assigned lines</p></div>
                        <strong className="text-right text-sm">{formatINR(row.billedValue)}</strong>
                      </div>
                    ))}
                  </div>
                ) : <EmptyMessage>No technician-assigned invoice items in this period.</EmptyMessage>}
              </SectionCard>
            </div>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <SectionCard title="Inquiry pipeline" subtitle="Company-wide because inquiries do not store a business assignment" icon={Activity}>
                {inquiriesError ? <UnavailableMessage source="Inquiry data" /> : <>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {[
                    ["Inquiries", inquirySummary.total],
                    ["Converted", inquirySummary.converted],
                    ["Follow-up", inquirySummary.followUp],
                    ["Lost", inquirySummary.lost],
                  ].map(([label, value]) => <div key={label} className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-500">{label}</p><p className="mt-1 text-xl font-bold">{value}</p></div>)}
                </div>
                <p className="mt-3 text-xs text-slate-500">Conversion is based on the inquiry’s saved status/flag; it is not a business-specific lead-to-invoice attribution.</p>
                </>}
              </SectionCard>
              <SectionCard title="Appointments" subtitle="Company-wide · grouped by appointment date" icon={CalendarDays}>
                {appointmentsError ? <UnavailableMessage source="Appointment data" /> : <>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {[
                    ["Appointments", appointmentSummary.total],
                    ["Scheduled", appointmentSummary.scheduled],
                    ["Done", appointmentSummary.done],
                    ["Cancelled", appointmentSummary.cancelled],
                  ].map(([label, value]) => <div key={label} className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-500">{label}</p><p className="mt-1 text-xl font-bold">{value}</p></div>)}
                </div>
                <p className="mt-3 text-xs text-slate-500">Appointments do not store a business link, so these counts remain company-wide when a business filter is selected.</p>
                </>}
              </SectionCard>
            </div>
          </TabsContent>

          <TabsContent value="costs" className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_1.4fr]">
              <SectionCard title="Expense assignment coverage" subtitle="Historical records without a business field remain Unassigned" icon={AlertTriangle}>
                <div className="space-y-4">
                  {(business === "All" ? [...BUSINESSES, "Unassigned" as const] : [business, "Unassigned" as const]).map(name => {
                    const value = expenseCoverage.totals[name];
                    const count = expenseCoverage.counts[name];
                    return (
                      <div key={name} className="flex items-center justify-between gap-4 border-b pb-3 last:border-0">
                        <div className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: name === "Unassigned" ? "#E4A14A" : BUSINESS_COLORS[name] }} /><span className="font-medium">{name}</span></div>
                        <div className="text-right"><p className="font-bold">{formatINR(value)}</p><p className="text-xs text-slate-500">{count} entries</p></div>
                      </div>
                    );
                  })}
                </div>
                <p className="mt-3 text-xs leading-5 text-slate-500">Expense records can now be assigned to Auto Gamma, AGNX, or Unassigned. Existing records are not auto-assigned.</p>
              </SectionCard>
              <SectionCard title="Largest expense records" subtitle="Selected period · includes only visible businesses and Unassigned" icon={Wallet}>
                {expenseByName.length ? (
                  <div className="h-[270px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={expenseByName} layout="vertical" margin={{ top: 4, right: 20, left: 8, bottom: 4 }}>
                        <CartesianGrid stroke="#e9edf2" horizontal={false} />
                        <XAxis type="number" tickFormatter={formatCompactINR} tick={{ fontSize: 10 }} />
                        <YAxis type="category" dataKey="name" width={120} tick={{ fontSize: 10 }} />
                        <Tooltip content={<ChartTooltip />} />
                        <Bar dataKey="value" name="Expense value" fill="#D28B16" radius={[0, 5, 5, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : <EmptyMessage>No expense records in this period.</EmptyMessage>}
              </SectionCard>
            </div>
            <SectionCard title="Shared inventory purchase value" subtitle="Vendor orders are not business-tagged and do not represent sold-stock cost" icon={Package}>
              {purchasesError ? <UnavailableMessage source="Vendor purchase data" /> : <>
              <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-500">Purchase records</p><p className="mt-1 text-xl font-bold">{currentPurchases.length}</p></div>
                <div className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-500">Recorded purchase value</p><p className="mt-1 text-xl font-bold">{formatCompactINR(inventoryPurchaseValue)}</p></div>
                <div className="rounded-lg bg-amber-50 p-3"><p className="text-xs text-amber-800">Attribution</p><p className="mt-1 text-sm font-semibold text-amber-950">Shared / unallocated</p></div>
              </div>
              {vendorRows.length ? (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
                  {vendorRows.map(row => <div key={row.name} className="flex items-center justify-between gap-3 rounded-lg border border-slate-100 px-3 py-2 text-sm"><span className="truncate text-slate-600">{row.name}</span><strong className="shrink-0">{formatINR(row.value)}</strong></div>)}
                </div>
              ) : <EmptyMessage>No vendor purchases in this period.</EmptyMessage>}
              <p className="mt-4 text-xs leading-5 text-slate-500">This is purchasing activity, including stock that may still be on hand. It is not subtracted from revenue as cost of goods sold.</p>
              </>}
            </SectionCard>
          </TabsContent>
        </Tabs>

        <footer className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <span>Reporting period: {periodLabel} · {selectedBusinessLabel}</span>
          <span>Payments use payment dates; invoice balances use invoices issued in the selected period.</span>
        </footer>
      </div>
    </Layout>
  );
}
