import "./_group.css";
import { useState } from "react";
import { ArrowLeft, CalendarX, CheckCircle2, ChevronLeft, ChevronRight, Clock, IndianRupee, Phone, Search, X } from "lucide-react";

const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function money(value: number) {
  return `₹${value.toLocaleString("en-IN")}`;
}

export function Current() {
  const [month, setMonth] = useState(9);
  const [year, setYear] = useState(2026);
  const [showAbsent, setShowAbsent] = useState(false);
  const advance = (direction: -1 | 1) => {
    const date = new Date(year, month - 1 + direction, 1);
    setMonth(date.getMonth() + 1);
    setYear(date.getFullYear());
  };

  return (
    <div className="min-h-screen bg-background p-8 text-foreground">
      <div className="mx-auto max-w-5xl space-y-6">
        <button className="mb-1 flex items-center gap-2 text-sm text-muted-foreground">
          <ArrowLeft className="h-4 w-4" /> Back to Technicians
        </button>
        <header className="flex items-start justify-between">
          <div className="flex items-start gap-4">
            <div className="grid h-12 w-12 place-items-center rounded-full bg-primary/10 text-lg font-bold text-primary">A</div>
            <div>
              <h1 className="text-2xl font-bold">Amin Khan</h1>
              <p className="mt-0.5 text-sm text-muted-foreground">Mechanical</p>
              <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
                <span className="rounded-full bg-green-100 px-2.5 py-1 text-xs font-medium text-green-700">Active</span>
                <span className="flex items-center gap-1 text-muted-foreground"><Phone className="h-3.5 w-3.5" /> 9691523254</span>
                <span className="text-muted-foreground">Joined: 2025-12-03</span>
                <strong className="flex items-center gap-1"><IndianRupee className="h-3.5 w-3.5" />{money(35000)}/month</strong>
              </div>
            </div>
          </div>
          <button className="rounded-lg border px-3 py-2 text-sm">Edit Details</button>
        </header>

        <div className="flex items-center gap-4 rounded-xl border border-border/60 bg-muted/20 px-5 py-3">
          <button onClick={() => advance(-1)} className="rounded-lg p-1.5 hover:bg-muted" aria-label="Previous month"><ChevronLeft className="h-5 w-5" /></button>
          <div className="flex-1 text-center">
            <p className="text-lg font-bold">{months[month - 1]} {year}</p>
          </div>
          <button onClick={() => advance(1)} className="rounded-lg p-1.5 hover:bg-muted" aria-label="Next month"><ChevronRight className="h-5 w-5" /></button>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <section className="overflow-hidden rounded-xl border border-border/60 bg-background">
            <div className="flex items-center justify-between border-b border-border/40 bg-muted/20 px-4 py-3">
              <span className="flex items-center gap-2 text-sm font-semibold"><IndianRupee className="h-4 w-4 text-muted-foreground" /> Salary — {months[month - 1]} {year}</span>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-700"><CheckCircle2 className="h-3 w-3" /> Paid</span>
            </div>
            <div className="space-y-3 p-4">
              <div className="grid grid-cols-3 gap-2 text-sm">
                <div><p className="mb-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">Salary Due</p><strong>{money(35000)}</strong></div>
                <div><p className="mb-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">Paid</p><strong className="text-emerald-600">{money(35000)}</strong></div>
                <div><p className="mb-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">Balance</p><strong>{money(0)}</strong></div>
              </div>
              <div className="divide-y divide-border/30 rounded-lg border border-border/40 bg-muted/30">
                <div className="flex items-center justify-between px-3 py-2 text-xs"><span className="text-muted-foreground">2026-09-17 · UPI</span><strong>{money(10000)}</strong></div>
                <div className="flex items-center justify-between px-3 py-2 text-xs"><span className="text-muted-foreground">2026-10-01 · Cash</span><strong>{money(25000)}</strong></div>
              </div>
            </div>
          </section>

          <section className="overflow-hidden rounded-xl border border-border/60 bg-background">
            <div className="flex items-center justify-between border-b border-border/40 bg-muted/20 px-4 py-3">
              <span className="flex items-center gap-2 text-sm font-semibold"><CalendarX className="h-4 w-4 text-muted-foreground" /> Absences — {months[month - 1]} {year}</span>
            </div>
            <div className="space-y-3 p-4">
              <p className="py-3 text-center text-sm text-muted-foreground">No absences this month</p>
              {showAbsent ? (
                <div className="flex items-center gap-2">
                  <input type="date" className="h-9 min-w-0 flex-1 rounded-md border bg-background px-2 text-sm" />
                  <button className="rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground">Mark Absent</button>
                  <button onClick={() => setShowAbsent(false)} className="rounded-md border p-2" aria-label="Cancel"><X className="h-4 w-4" /></button>
                </div>
              ) : (
                <button onClick={() => setShowAbsent(true)} className="flex h-9 w-full items-center justify-center gap-2 rounded-md border text-sm"><CalendarX className="h-4 w-4" /> Mark Absent</button>
              )}
            </div>
          </section>
        </div>

        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide"><IndianRupee className="h-4 w-4" /> Salary History — All Months <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-normal">4 records</span></h2>
            <div className="relative w-48"><Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" /><input className="h-8 w-full rounded-md border bg-background pl-8 text-sm" placeholder="Filter by month…" /></div>
          </div>
          <div className="overflow-hidden rounded-xl border border-border/60 bg-background">
            <div className="grid grid-cols-12 gap-2 border-b border-border/40 bg-muted/30 px-5 py-2.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
              <span className="col-span-3">Month</span><span className="col-span-3">Last Payment</span><span className="col-span-2">Salary Due</span><span className="col-span-2">Paid</span><span className="col-span-2">Status</span>
            </div>
            {[
              ["November 2026", "2026-11-01 · Cash", "₹35,000", "₹35,000"],
              ["September 2026", "2026-10-01 · Cash", "₹35,000", "₹35,000"],
              ["July 2026", "2026-08-01 · UPI", "₹35,000", "₹20,500"],
            ].map(([label, payment, due, paid]) => (
              <div key={label} className="grid grid-cols-12 items-center gap-2 border-b border-border/40 px-5 py-3 text-sm last:border-0">
                <strong className="col-span-3">{label}</strong><span className="col-span-3 text-xs text-muted-foreground">{payment}</span><span className="col-span-2">{due}</span><span className="col-span-2 text-emerald-600">{paid}</span>
                <span className="col-span-2 inline-flex items-center gap-1 text-xs text-emerald-700"><Clock className="h-3 w-3" /> Recorded</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
