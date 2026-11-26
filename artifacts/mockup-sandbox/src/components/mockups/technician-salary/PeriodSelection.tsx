import "./_group.css";
import { useMemo, useState } from "react";
import { CalendarDays, CalendarX, CheckCircle2, ChevronDown, Clock, IndianRupee, Phone, Plus } from "lucide-react";

const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function money(value: number) {
  return `₹${value.toLocaleString("en-IN")}`;
}

export function PeriodSelection() {
  const [month, setMonth] = useState(10);
  const [year, setYear] = useState(2026);
  const [createdMonths, setCreatedMonths] = useState<string[]>([]);
  const years = useMemo(() => Array.from({ length: 8 }, (_, index) => 2026 - index), []);
  const selectedKey = `${year}-${String(month).padStart(2, "0")}`;
  const hasRecord = createdMonths.includes(selectedKey) || (month === 9 && year === 2026);

  return (
    <div className="min-h-screen bg-background p-8 text-foreground">
      <div className="mx-auto max-w-5xl space-y-6">
        <button className="mb-1 text-sm text-muted-foreground">← Back to Technicians</button>
        <header className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="grid h-12 w-12 place-items-center rounded-full bg-primary/10 text-lg font-bold text-primary">A</div>
            <div>
              <h1 className="text-2xl font-bold">Amin Khan</h1>
              <p className="mt-0.5 text-sm text-muted-foreground">Mechanical</p>
              <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
                <span className="rounded-full bg-green-100 px-2.5 py-1 text-xs font-medium text-green-700">Active</span>
                <span className="flex items-center gap-1 text-muted-foreground"><Phone className="h-3.5 w-3.5" /> 9691523254</span>
                <span className="font-semibold">{money(35000)} / month</span>
              </div>
            </div>
          </div>
          <button className="rounded-lg border px-3 py-2 text-sm">Edit Details</button>
        </header>

        <section className="rounded-xl border border-border/60 bg-background p-5 shadow-sm">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-base font-bold"><CalendarDays className="h-4 w-4 text-primary" /> Choose salary month</h2>
              <p className="mt-1 text-sm text-muted-foreground">Select the month you are paying for, even if you are recording it later.</p>
            </div>
            <button className="rounded-full bg-primary/10 px-3 py-1.5 text-sm font-semibold text-primary">Current month: Nov 2026</button>
          </div>
          <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <label className="space-y-1.5 text-sm font-medium">
              <span>Month</span>
              <span className="relative block">
                <select value={month} onChange={(event) => setMonth(Number(event.target.value))} className="h-11 w-full appearance-none rounded-md border border-input bg-background px-3 pr-9">
                  {months.map((name, index) => <option key={name} value={index + 1}>{name}</option>)}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              </span>
            </label>
            <label className="space-y-1.5 text-sm font-medium">
              <span>Year</span>
              <span className="relative block">
                <select value={year} onChange={(event) => setYear(Number(event.target.value))} className="h-11 w-full appearance-none rounded-md border border-input bg-background px-3 pr-9">
                  {years.map((value) => <option key={value}>{value}</option>)}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              </span>
            </label>
            <div className="rounded-lg bg-muted/40 px-4 py-2.5 text-sm sm:min-w-36">
              <p className="text-xs text-muted-foreground">Selected period</p>
              <p className="font-bold">{months[month - 1]} {year}</p>
            </div>
          </div>
        </section>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <section className="overflow-hidden rounded-xl border border-border/60 bg-background">
            <div className="flex items-center justify-between border-b border-border/40 bg-muted/20 px-4 py-3">
              <span className="flex items-center gap-2 text-sm font-semibold"><IndianRupee className="h-4 w-4 text-muted-foreground" /> Salary for {months[month - 1]} {year}</span>
              {hasRecord && <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-700"><CheckCircle2 className="h-3 w-3" /> Paid</span>}
            </div>
            <div className="space-y-3 p-4">
              {!hasRecord ? (
                <div className="rounded-lg border border-dashed border-border px-4 py-7 text-center">
                  <p className="font-semibold">No salary record for {months[month - 1]} {year}</p>
                  <p className="mt-1 text-sm text-muted-foreground">This month is ready to record; it won’t be saved under today’s month.</p>
                  <button onClick={() => setCreatedMonths((items) => [...items, selectedKey])} className="mt-4 inline-flex h-10 items-center justify-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground"><Plus className="h-4 w-4" /> Create salary record · {money(35000)}</button>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-3 gap-2 text-sm">
                    <div><p className="mb-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">Salary Due</p><strong>{money(35000)}</strong></div>
                    <div><p className="mb-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">Paid</p><strong className="text-emerald-600">{money(35000)}</strong></div>
                    <div><p className="mb-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">Balance</p><strong>{money(0)}</strong></div>
                  </div>
                  <div className="divide-y divide-border/30 rounded-lg border border-border/40 bg-muted/30">
                    <div className="flex items-center justify-between px-3 py-2 text-xs"><span className="text-muted-foreground">Actual payment · 2026-10-01 · Cash</span><strong>{money(35000)}</strong></div>
                  </div>
                  <button className="h-9 w-full rounded-md border text-sm font-medium">View or record payment</button>
                </>
              )}
            </div>
          </section>

          <section className="overflow-hidden rounded-xl border border-border/60 bg-background">
            <div className="flex items-center justify-between border-b border-border/40 bg-muted/20 px-4 py-3">
              <span className="flex items-center gap-2 text-sm font-semibold"><CalendarX className="h-4 w-4 text-muted-foreground" /> Absences — {months[month - 1]} {year}</span>
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-700">0 days</span>
            </div>
            <div className="space-y-3 p-4">
              <div className="rounded-lg bg-muted/30 px-4 py-6 text-center">
                <CalendarX className="mx-auto h-5 w-5 text-muted-foreground" />
                <p className="mt-2 text-sm text-muted-foreground">No absences recorded for this month.</p>
              </div>
              <button className="h-9 w-full rounded-md border text-sm font-medium">Mark absent in {months[month - 1]}</button>
            </div>
          </section>
        </div>

        <section className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-bold uppercase tracking-wide">Recent salary records</h2>
            <span className="text-xs text-muted-foreground">4 records</span>
          </div>
          <div className="overflow-hidden rounded-xl border border-border/60 bg-background">
            {[
              ["November 2026", "₹35,000", "Paid"],
              ["September 2026", "₹35,000", "Paid"],
              ["July 2026", "₹20,500 / ₹35,000", "Partial"],
            ].map(([label, amount, status]) => (
              <div key={label} className="flex flex-wrap items-center justify-between gap-2 border-b border-border/40 px-5 py-3 text-sm last:border-0">
                <strong>{label}</strong><span className="text-muted-foreground">{amount}</span><span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${status === "Paid" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}>{status}</span>
              </div>
            ))}
          </div>
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><Clock className="h-3.5 w-3.5" /> Payment dates below show when money was actually paid, not the salary month selected above.</p>
        </section>
      </div>
    </div>
  );
}
