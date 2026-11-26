import "./_group.css";
import { useMemo, useState } from "react";
import {
  Bar, CartesianGrid, Cell, ComposedChart, Line, Pie,
  PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import {
  ArrowDownRight, ArrowUpRight, CalendarDays, Check, ChevronDown, CircleHelp,
  Clock3, FileText, Filter, Gauge, IndianRupee, Layers3, MoreHorizontal,
  Package, Search, Users, Wrench,
} from "lucide-react";

type Business = "All businesses" | "Auto Gamma" | "AGNX";
type Period = "Last 3 months" | "Last 6 months" | "All sample months";

const months = ["Oct ’25", "Nov ’25", "Dec ’25", "Jan ’26", "Feb ’26", "Mar ’26"];
const invoiceLedger = [
  { business: "Auto Gamma", no: "AG-26-041", date: "14 Mar", customer: "Nikhil Deshmukh", amount: 248000, paid: 198000, status: "Partial" },
  { business: "AGNX", no: "NX-26-018", date: "12 Mar", customer: "Aarav Mobility", amount: 186500, paid: 186500, status: "Paid" },
  { business: "Auto Gamma", no: "AG-26-039", date: "11 Mar", customer: "Rhea Kulkarni", amount: 96000, paid: 0, status: "Unpaid" },
  { business: "Auto Gamma", no: "AG-26-037", date: "08 Mar", customer: "Siddharth Rao", amount: 312000, paid: 250000, status: "Partial" },
];

const trendAll = [
  { month: months[0], revenue: 1180000, collected: 940000, expenses: 452000 },
  { month: months[1], revenue: 1460000, collected: 1210000, expenses: 518000 },
  { month: months[2], revenue: 1320000, collected: 1100000, expenses: 486000 },
  { month: months[3], revenue: 1710000, collected: 1450000, expenses: 603000 },
  { month: months[4], revenue: 1540000, collected: 1280000, expenses: 574000 },
  { month: months[5], revenue: 1890000, collected: 1520000, expenses: 682000 },
];
const trendAG = [
  { month: months[0], revenue: 930000, collected: 760000, expenses: 362000 },
  { month: months[1], revenue: 1100000, collected: 920000, expenses: 421000 },
  { month: months[2], revenue: 1020000, collected: 850000, expenses: 384000 },
  { month: months[3], revenue: 1280000, collected: 1070000, expenses: 477000 },
  { month: months[4], revenue: 1160000, collected: 970000, expenses: 439000 },
  { month: months[5], revenue: 1410000, collected: 1130000, expenses: 526000 },
];
const trendNX = [
  { month: months[0], revenue: 250000, collected: 180000, expenses: 90000 },
  { month: months[1], revenue: 360000, collected: 290000, expenses: 97000 },
  { month: months[2], revenue: 300000, collected: 250000, expenses: 102000 },
  { month: months[3], revenue: 430000, collected: 380000, expenses: 126000 },
  { month: months[4], revenue: 380000, collected: 310000, expenses: 135000 },
  { month: months[5], revenue: 480000, collected: 390000, expenses: 156000 },
];

const fmt = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const short = (n: number) => n >= 100000 ? `₹${(n / 100000).toFixed(1)}L` : `₹${(n / 1000).toFixed(0)}k`;
const businessColor: Record<string, string> = { "Auto Gamma": "#d44934", AGNX: "#527c76", Unassigned: "#a3a29b" };

function Tip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return <div className="bo-tip"><strong>{label}</strong>{payload.map((p: any) => <span key={p.dataKey} style={{ color: p.color }}>{p.name}: {fmt(p.value)}</span>)}</div>;
}

function Stat({ label, value, detail, icon: Icon, tone, trend, delta }: any) {
  return <div className="bo-stat">
    <div className="bo-stat-top"><span>{label}</span><span className={`bo-stat-icon ${tone}`}><Icon size={16} /></span></div>
    <div className="bo-stat-value">{value}</div>
    <div className="bo-stat-foot"><span>{detail}</span><span className={`bo-delta ${trend === "down" ? "down" : ""}`}>{trend === "down" ? <ArrowDownRight size={13} /> : <ArrowUpRight size={13} />}{delta}</span></div>
  </div>;
}

export function BusinessOverview() {
  const [business, setBusiness] = useState<Business>("All businesses");
  const [period, setPeriod] = useState<Period>("Last 6 months");
  const [invoiceSearch, setInvoiceSearch] = useState("");
  const [showPeriod, setShowPeriod] = useState(false);
  const monthsToShow = period === "Last 3 months" ? 3 : 6;

  const trend = useMemo(() => {
    const source = business === "Auto Gamma" ? trendAG : business === "AGNX" ? trendNX : trendAll;
    return source.slice(-monthsToShow);
  }, [business, monthsToShow]);
  const revenue = trend.reduce((s, m) => s + m.revenue, 0);
  const collected = trend.reduce((s, m) => s + m.collected, 0);
  const outstanding = revenue - collected;
  const invoices = useMemo(() => invoiceLedger.filter(i => (business === "All businesses" || i.business === business) && `${i.no} ${i.customer}`.toLowerCase().includes(invoiceSearch.toLowerCase())), [business, invoiceSearch]);
  const mix = business === "AGNX"
    ? [{ name: "Accessories", value: 42, color: "#527c76" }, { name: "PPF", value: 33, color: "#d98b56" }, { name: "Services", value: 25, color: "#d44934" }]
    : [{ name: "Services", value: 39, color: "#d44934" }, { name: "PPF", value: 34, color: "#d98b56" }, { name: "Accessories", value: 19, color: "#527c76" }, { name: "Other", value: 8, color: "#aaa79d" }];
  const expenseRows = [
    { label: "Workshop & utilities", meta: "Rent, electricity, maintenance", ag: 286000, nx: 0, assigned: true },
    { label: "Materials & consumables", meta: "Paint, film, detailing supplies", ag: 178500, nx: 42600, assigned: true },
    { label: "Staff & operations", meta: "Payroll and day-to-day costs", ag: 92000, nx: 37500, assigned: true },
    { label: "Historical expenses", meta: "Business not tagged in source records", ag: 74000, nx: 0, assigned: false },
  ].filter(r => business === "All businesses" || (business === "Auto Gamma" ? r.ag > 0 : r.nx > 0));

  return <main className="bo-page">
    <style>{`
      .bo-page{--ink:#292d2a;--muted:#777c75;--line:#e8e7df;--paper:#f6f5ef;--surface:#fffefa;--accent:#d44934;--green:#527c76;color:var(--ink);background:var(--paper);min-height:100dvh;padding:26px clamp(18px,4vw,56px) 56px;font-family:var(--font-body);position:relative;isolation:isolate}
      .bo-page:before{content:"";position:fixed;inset:0;pointer-events:none;z-index:-1;opacity:.18;background-image:url("data:image/svg+xml,%3Csvg viewBox='0 0 180 180' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.92' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.12'/%3E%3C/svg%3E")}
      .bo-wrap{max-width:1380px;margin:auto}.bo-topline{display:flex;align-items:center;justify-content:space-between;padding:0 0 20px;border-bottom:1px solid var(--line);font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:var(--muted)}
      .bo-brand{display:flex;align-items:center;gap:10px;color:var(--ink);font-weight:700;letter-spacing:.14em}.bo-mark{width:29px;height:29px;background:var(--accent);color:#fffefa;display:grid;place-items:center;font:700 13px var(--font-display);letter-spacing:-.08em;border-radius:8px 2px 8px 2px}.bo-crumb{display:flex;gap:9px;align-items:center}.bo-crumb b{color:var(--ink);font-weight:600}
      .bo-heading{display:flex;align-items:flex-end;justify-content:space-between;gap:24px;padding:30px 0 24px}.bo-eyebrow{color:var(--accent);font:700 10px var(--font-display);letter-spacing:.18em;text-transform:uppercase;margin-bottom:8px}.bo-title{font:600 clamp(30px,4vw,43px)/1.04 var(--font-display);letter-spacing:-.045em;margin:0}.bo-sub{font-size:13px;color:var(--muted);margin:9px 0 0}.bo-controls{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
      .bo-scope,.bo-period{display:flex;align-items:center;border:1px solid var(--line);background:var(--surface);border-radius:9px;padding:4px;gap:2px}.bo-scope button,.bo-period button{border:0;background:transparent;color:#777c75;font:600 11px var(--font-body);padding:9px 12px;border-radius:6px;cursor:pointer;transition:background .18s,color .18s,transform .18s;white-space:nowrap}.bo-scope button:hover,.bo-period button:hover{color:var(--ink)}.bo-scope button.selected{background:#eeeae0;color:var(--ink)}.bo-period{padding:0;position:relative}.bo-period>button{display:flex;align-items:center;gap:8px;color:var(--ink);padding:10px 12px}.bo-period-menu{position:absolute;right:0;top:calc(100% + 7px);z-index:4;background:var(--surface);border:1px solid var(--line);border-radius:9px;box-shadow:0 12px 35px #3833221a;padding:5px;min-width:155px}.bo-period-menu button{display:block;text-align:left;width:100%;padding:9px 10px}.bo-period-menu button.selected{background:#eeeae0;color:var(--ink)}
      .bo-demo{display:inline-flex;align-items:center;gap:7px;border:1px solid #e6cfaa;background:#f8efdf;color:#90642e;border-radius:20px;padding:6px 10px;font-size:10px;font-weight:700;letter-spacing:.04em}.bo-demo i{width:6px;height:6px;background:#cf9145;border-radius:50%}
      .bo-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));border:1px solid var(--line);border-radius:13px;background:var(--surface);overflow:hidden;margin-bottom:22px}.bo-stat{padding:19px 21px 17px;min-width:0}.bo-stat+.bo-stat{border-left:1px solid var(--line)}.bo-stat-top{display:flex;justify-content:space-between;align-items:center;color:#767a74;font-size:11px;font-weight:600}.bo-stat-icon{width:29px;height:29px;border-radius:8px;display:grid;place-items:center}.bo-stat-icon.red{background:#f8e8e3;color:var(--accent)}.bo-stat-icon.green{background:#e7efeb;color:var(--green)}.bo-stat-icon.gold{background:#f4eddd;color:#aa7a3b}.bo-stat-icon.ink{background:#eeece5;color:#62645c}.bo-stat-value{font:600 clamp(21px,2.2vw,29px)/1.1 var(--font-display);letter-spacing:-.035em;margin:16px 0 12px;white-space:nowrap}.bo-stat-foot{display:flex;justify-content:space-between;gap:5px;align-items:center;font-size:10px;color:var(--muted)}.bo-delta{display:inline-flex;align-items:center;gap:2px;color:var(--green);font-weight:700}.bo-delta.down{color:var(--accent)}
      .bo-note{display:flex;align-items:flex-start;gap:9px;color:#6d716b;font-size:11px;line-height:1.55;margin:-6px 0 21px;padding:0 3px}.bo-note svg{color:#a17e50;flex:none;margin-top:1px}
      .bo-chart-card,.bo-card{border:1px solid var(--line);border-radius:13px;background:var(--surface);overflow:hidden}.bo-chart-card{padding:20px 21px 16px;margin-bottom:15px}.bo-chart-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;margin-bottom:13px}.bo-section-title{font:600 16px var(--font-display);letter-spacing:-.02em;margin:0}.bo-section-sub{font-size:11px;color:var(--muted);margin:5px 0 0}.bo-legend{display:flex;gap:15px;flex-wrap:wrap}.bo-legend span{display:flex;gap:6px;align-items:center;font-size:10px;color:#666b64}.bo-legend i{display:block;width:7px;height:7px;border-radius:50%}.bo-chart{height:250px}.bo-chart .recharts-cartesian-grid-horizontal line{stroke:#eeede7}.bo-chart .recharts-cartesian-axis-tick-value{fill:#878a83;font-size:10px}.bo-chart .recharts-legend-wrapper{font-size:10px}.bo-tip{display:grid;gap:5px;padding:10px 12px;border:1px solid var(--line);background:#fffefa;border-radius:9px;box-shadow:0 8px 22px #27251b12;font-size:11px}.bo-tip strong{font-family:var(--font-display);margin-bottom:3px}
      .bo-grid{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(300px,.85fr);gap:15px;margin-bottom:15px}.bo-card{padding:18px 19px}.bo-card-head{display:flex;justify-content:space-between;align-items:flex-start;gap:10px;margin-bottom:17px}.bo-tag{font-size:9px;letter-spacing:.08em;text-transform:uppercase;border:1px solid var(--line);border-radius:20px;color:#70756e;padding:5px 8px;white-space:nowrap}.bo-expense-list{display:grid}.bo-expense-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:12px;padding:12px 0;border-top:1px solid #efeee9}.bo-expense-name{font-size:11px;font-weight:700}.bo-expense-meta{font-size:10px;color:var(--muted);margin-top:4px}.bo-expense-amount{text-align:right;font-size:12px;font-weight:700}.bo-expense-amount small{display:block;font-size:9px;color:var(--muted);font-weight:500;margin-top:4px}.bo-expense-amount .unassigned{color:#9a7951}.bo-spend-banner{display:flex;align-items:center;justify-content:space-between;gap:10px;background:#f1f0e8;border-radius:8px;margin-top:13px;padding:12px}.bo-spend-banner span:first-child{font-size:10px;font-weight:700}.bo-spend-banner small{display:block;color:var(--muted);font-size:9px;margin-top:4px}.bo-spend-banner strong{font:600 14px var(--font-display)}
      .bo-mix-content{display:flex;align-items:center;gap:10px}.bo-donut{width:48%;height:188px;min-width:150px}.bo-mix-list{display:grid;gap:13px;flex:1}.bo-mix-line{display:grid;grid-template-columns:1fr auto;gap:4px 8px;font-size:10px}.bo-mix-name{display:flex;align-items:center;gap:7px;font-weight:600}.bo-mix-name i{width:7px;height:7px;border-radius:50%}.bo-mix-line strong{font-size:10px}.bo-track{grid-column:1/3;background:#eeede7;height:4px;border-radius:8px;overflow:hidden}.bo-track i{display:block;height:100%;border-radius:8px}
      .bo-lower-grid{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(270px,.8fr);gap:15px;margin-bottom:15px}.bo-tabs{display:flex;gap:4px;border-bottom:1px solid var(--line);margin:-2px -2px 0}.bo-tabs button{border:0;background:none;padding:10px 11px 11px;font:600 10px var(--font-body);color:var(--muted);cursor:pointer;position:relative}.bo-tabs button.active{color:var(--accent)}.bo-tabs button.active:after{content:"";height:2px;background:var(--accent);position:absolute;bottom:-1px;left:10px;right:10px}.bo-list{display:grid}.bo-row{display:grid;grid-template-columns:minmax(0,1.35fr) .65fr .65fr;gap:8px;align-items:center;padding:12px 2px;border-bottom:1px solid #efeee9}.bo-row:last-child{border-bottom:0}.bo-row-head{font-size:9px;color:#94978f;text-transform:uppercase;letter-spacing:.09em;padding:11px 2px 8px}.bo-invoice{display:flex;align-items:center;gap:9px;min-width:0}.bo-invoice-icon{width:30px;height:30px;background:#f2f0e8;border-radius:8px;display:grid;place-items:center;color:#6b7068;flex:none}.bo-invoice b{font-size:10px;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.bo-invoice small{display:block;color:var(--muted);font-size:9px;margin-top:3px}.bo-money{font-size:10px;font-weight:700}.bo-money small{display:block;color:var(--muted);font-size:9px;font-weight:500;margin-top:3px}.bo-status{display:inline-flex;font-size:9px;font-weight:700;border-radius:20px;padding:5px 8px;background:#f1efe8;color:#6f716a}.bo-status.paid{background:#e8f0eb;color:#4f776c}.bo-status.partial{background:#f6efdf;color:#a17940}.bo-status.unpaid{background:#f8e9e5;color:#b44c3b}.bo-search{display:flex;align-items:center;gap:6px;border:1px solid var(--line);border-radius:7px;padding:6px 8px;color:#868980}.bo-search input{outline:none;border:0;background:transparent;width:108px;font:10px var(--font-body);color:var(--ink)}.bo-global{margin:0 0 12px;background:#f5f2e9;border:1px solid #ebe5d7;border-radius:8px;padding:9px 10px;display:flex;gap:7px;color:#776c59;font-size:9px;line-height:1.45}.bo-global svg{flex:none}
      .bo-ops{display:grid;gap:0}.bo-op{display:flex;align-items:center;gap:10px;padding:12px 0;border-top:1px solid #efeee9}.bo-op-icon{width:29px;height:29px;border-radius:8px;background:#f2eee5;display:grid;place-items:center;color:#75776d;flex:none}.bo-op-copy{flex:1;min-width:0}.bo-op-copy b{font-size:10px;display:block}.bo-op-copy span{font-size:9px;color:var(--muted);display:block;margin-top:3px}.bo-op-value{text-align:right;font:600 12px var(--font-display)}.bo-op-value small{display:block;color:var(--muted);font:9px var(--font-body);margin-top:3px}
      .bo-insights{display:grid;grid-template-columns:repeat(3,1fr);gap:11px;margin:15px 0}.bo-insight{border-radius:11px;padding:14px 15px;background:#eeede5;display:flex;gap:10px}.bo-insight:nth-child(2){background:#f4e9e3}.bo-insight:nth-child(3){background:#e9efeb}.bo-insight-mark{width:22px;height:22px;border-radius:50%;background:#fffefa8a;display:grid;place-items:center;flex:none;color:#796b54}.bo-insight b{font:600 11px var(--font-display);display:block;margin:1px 0 5px}.bo-insight p{font-size:9px;color:#74766f;line-height:1.5;margin:0}
      .bo-bottom{display:flex;align-items:center;justify-content:space-between;gap:12px;border-top:1px solid var(--line);padding-top:16px;color:#8a8c84;font-size:9px}.bo-bottom strong{color:#656a63}.bo-bottom-right{display:flex;gap:15px;align-items:center}.bo-bottom-right span{display:flex;gap:5px;align-items:center}
      .bo-enter{animation:bo-in .45s both}.bo-enter:nth-child(2){animation-delay:.04s}.bo-enter:nth-child(3){animation-delay:.08s}.bo-enter:nth-child(4){animation-delay:.12s}@keyframes bo-in{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:translateY(0)}}
      @media(max-width:900px){.bo-heading{align-items:flex-start;flex-direction:column}.bo-controls{width:100%}.bo-grid,.bo-lower-grid{grid-template-columns:1fr}.bo-stat{padding:16px}.bo-stat-foot{flex-wrap:wrap}.bo-insights{grid-template-columns:1fr}.bo-chart{height:225px}}
      @media(max-width:600px){.bo-page{padding:18px 14px 36px}.bo-topline{align-items:flex-start}.bo-crumb{display:none}.bo-heading{padding:23px 0 18px}.bo-controls{align-items:stretch}.bo-scope{width:100%;justify-content:space-around}.bo-scope button{padding:8px 9px;font-size:10px}.bo-period{width:100%}.bo-period>button{width:100%;justify-content:space-between}.bo-kpis{grid-template-columns:1fr 1fr}.bo-stat{padding:13px 12px}.bo-stat:nth-child(3){border-left:0;border-top:1px solid var(--line)}.bo-stat:nth-child(4){border-top:1px solid var(--line)}.bo-stat-value{font-size:21px;margin:12px 0 8px}.bo-stat-foot{font-size:9px}.bo-chart-card,.bo-card{padding:15px 13px}.bo-chart-head{flex-direction:column}.bo-chart{height:205px}.bo-mix-content{gap:0}.bo-donut{width:42%;min-width:120px;height:155px}.bo-mix-list{gap:10px}.bo-row{grid-template-columns:minmax(0,1fr) auto}.bo-row-head{display:none}.bo-row .bo-status{grid-column:2;grid-row:1}.bo-row .bo-money{grid-column:2;text-align:right}.bo-invoice{grid-row:1/3}.bo-search input{width:70px}.bo-bottom{align-items:flex-start;flex-direction:column}.bo-bottom-right{flex-wrap:wrap}}
    `}</style>
    <div className="bo-wrap bo-enter">
      <div className="bo-topline">
        <div className="bo-brand"><span className="bo-mark">AG</span><span>AUTO GAMMA <span style={{ color: "#b5b2a8" }}>/</span> MANAGEMENT</span></div>
        <div className="bo-crumb"><span>Operations</span><span>/</span><b>Analytics</b></div>
      </div>

      <header className="bo-heading">
        <div>
          <div className="bo-eyebrow">Business intelligence · Pune</div>
          <h1 className="bo-title">The business, in focus.</h1>
          <p className="bo-sub">A clearer read on invoices, cash collected, and workshop activity.</p>
        </div>
        <div className="bo-controls">
          <div className="bo-scope" aria-label="Choose business view">{(["All businesses", "Auto Gamma", "AGNX"] as Business[]).map(b => <button key={b} className={business === b ? "selected" : ""} onClick={() => setBusiness(b)}>{b}</button>)}</div>
          <div className="bo-period"><button onClick={() => setShowPeriod(!showPeriod)}><CalendarDays size={14} />{period}<ChevronDown size={13} /></button>{showPeriod && <div className="bo-period-menu">{(["Last 3 months", "Last 6 months", "All sample months"] as Period[]).map(p => <button className={p === period ? "selected" : ""} key={p} onClick={() => { setPeriod(p); setShowPeriod(false); }}>{p}</button>)}</div>}</div>
        </div>
      </header>

      <div className="bo-kpis bo-enter">
        <Stat label="Invoiced revenue" value={short(revenue)} detail={`${trend.length} months · invoice date`} icon={IndianRupee} tone="red" trend="up" delta="12.8%" />
        <Stat label="Payments collected" value={short(collected)} detail="Payments recorded against invoices" icon={Check} tone="green" trend="up" delta="8.4%" />
        <Stat label="Outstanding balance" value={short(outstanding)} detail="Invoiced less recorded payments" icon={Clock3} tone="gold" trend="down" delta="3.1%" />
        <Stat label="Tracked operating spend" value={short(business === "AGNX" ? 216000 : business === "Auto Gamma" ? 1685000 : 1901000)} detail="Tagged expenses only · excludes inventory" icon={Layers3} tone="ink" trend="up" delta="6.2%" />
      </div>
      <div className="bo-note"><CircleHelp size={14} /><span><b>Sample prototype data — not live results.</b> Revenue is based on invoice date; collections are payments recorded in the selected period. Spend is incomplete where older expenses are unassigned. No profit figure is shown because cost coverage is partial.</span></div>

      <section className="bo-chart-card bo-enter">
        <div className="bo-chart-head">
          <div><h2 className="bo-section-title">Revenue & cash movement</h2><p className="bo-section-sub">Monthly view · values in ₹ · invoices are not the same as cash received</p></div>
          <div className="bo-legend"><span><i style={{ background: "#d44934" }} />Invoiced</span><span><i style={{ background: "#527c76" }} />Collected</span><span><i style={{ background: "#d9b783" }} />Tracked expenses</span></div>
        </div>
        <div className="bo-chart"><ResponsiveContainer width="100%" height="100%"><ComposedChart data={trend} margin={{ top: 8, right: 10, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} strokeDasharray="2 4" /><XAxis dataKey="month" tickLine={false} axisLine={false} />
          <YAxis tickFormatter={short} tickLine={false} axisLine={false} width={54} />
          <Tooltip content={<Tip />} />
          <Bar dataKey="revenue" name="Invoiced" fill="#d44934" radius={[4,4,0,0]} maxBarSize={26} />
          <Bar dataKey="collected" name="Collected" fill="#527c76" radius={[4,4,0,0]} maxBarSize={26} />
          <Line dataKey="expenses" name="Tracked expenses" stroke="#c59a5e" strokeWidth={2} dot={{ r: 3, fill: "#c59a5e", strokeWidth: 0 }} />
        </ComposedChart></ResponsiveContainer></div>
      </section>

      <div className="bo-grid">
        <section className="bo-card bo-enter">
          <div className="bo-card-head"><div><h2 className="bo-section-title">Expense coverage</h2><p className="bo-section-sub">Business-tagged costs and what still needs attribution</p></div><span className="bo-tag">Spend, not profit</span></div>
          <div className="bo-expense-list">{expenseRows.map(row => {
            const value = business === "AGNX" ? row.nx : business === "Auto Gamma" ? row.ag : row.ag + row.nx;
            return <div className="bo-expense-row" key={row.label}><div><div className="bo-expense-name">{row.label}</div><div className="bo-expense-meta">{row.meta}</div></div><div className="bo-expense-amount"><span className={!row.assigned ? "unassigned" : ""}>{fmt(value)}</span><small>{!row.assigned ? "Not allocated" : business === "All businesses" && row.nx > 0 ? `AG ${fmt(row.ag)} · NX ${fmt(row.nx)}` : business === "All businesses" ? "Auto Gamma" : business}</small></div></div>;
          })}</div>
          {business !== "AGNX" && <div className="bo-spend-banner"><span>Shared vendor inventory purchases<small>Shown separately; business attribution unavailable</small></span><strong>{fmt(257000)}</strong></div>}
        </section>
        <section className="bo-card bo-enter">
          <div className="bo-card-head"><div><h2 className="bo-section-title">Invoiced item mix</h2><p className="bo-section-sub">Revenue by item type · {business === "All businesses" ? "both businesses" : business}</p></div><span className="bo-tag">Invoice items</span></div>
          <div className="bo-mix-content"><div className="bo-donut"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={mix} dataKey="value" nameKey="name" innerRadius={47} outerRadius={67} paddingAngle={3} stroke="none">{mix.map(i => <Cell key={i.name} fill={i.color} />)}</Pie><Tooltip formatter={(v: any) => `${v}%`} /></PieChart></ResponsiveContainer></div><div className="bo-mix-list">{mix.map(m => <div className="bo-mix-line" key={m.name}><span className="bo-mix-name"><i style={{ background: m.color }} />{m.name}</span><strong>{m.value}%</strong><div className="bo-track"><i style={{ width: `${m.value}%`, background: m.color }} /></div></div>)}</div></div>
        </section>
      </div>

      <div className="bo-lower-grid">
        <section className="bo-card bo-enter">
          <div className="bo-card-head" style={{ marginBottom: 7 }}>
            <div><h2 className="bo-section-title">Invoice register</h2><p className="bo-section-sub">Latest billed work and payment status</p></div>
            <label className="bo-search"><Search size={13} /><input value={invoiceSearch} onChange={e => setInvoiceSearch(e.target.value)} placeholder="Find invoice" aria-label="Search invoices" /><Filter size={12} /></label>
          </div>
          <div className="bo-global"><CircleHelp size={13} />Invoice status is business-specific. Outstanding is invoice total less recorded payments; credits and unrecorded receipts may not be reflected in this sample.</div>
          <div className="bo-list">
            <div className="bo-row bo-row-head"><span>Invoice / customer</span><span>Amount</span><span>Status</span></div>
            {invoices.length ? invoices.map(inv => <div className="bo-row" key={inv.no}>
              <div className="bo-invoice"><span className="bo-invoice-icon"><FileText size={14} /></span><span><b>{inv.no} <small style={{ display: "inline", marginLeft: 5 }}>{inv.business === "AGNX" ? "NX" : "AG"}</small></b><small>{inv.customer} · {inv.date}</small></span></div>
              <div className="bo-money">{fmt(inv.amount)}<small>Paid {fmt(inv.paid)}</small></div>
              <span className={`bo-status ${inv.status.toLowerCase()}`}>{inv.status}</span>
            </div>) : <div style={{ padding: "24px 3px", color: "#777c75", fontSize: 11 }}>No matching invoices in this sample.</div>}
          </div>
        </section>
        <section className="bo-card bo-enter">
          <div className="bo-card-head"><div><h2 className="bo-section-title">Workshop pulse</h2><p className="bo-section-sub">Operational modules · current sample snapshot</p></div><span className="bo-tag">Global + tagged</span></div>
          <div className="bo-global"><CircleHelp size={13} />Appointments and inquiries are global totals in this prototype; they are not split by business.</div>
          <div className="bo-ops">
            <div className="bo-op"><span className="bo-op-icon"><Wrench size={15} /></span><div className="bo-op-copy"><b>Job cards in progress</b><span>5 completed · 3 active · 2 awaiting</span></div><div className="bo-op-value">10<small>all workshop</small></div></div>
            <div className="bo-op"><span className="bo-op-icon"><CalendarDays size={15} /></span><div className="bo-op-copy"><b>Appointments this month</b><span>Confirmed and completed visits</span></div><div className="bo-op-value">28<small>global</small></div></div>
            <div className="bo-op"><span className="bo-op-icon"><Users size={15} /></span><div className="bo-op-copy"><b>New inquiries</b><span>9 converted to appointments</span></div><div className="bo-op-value">17<small>global</small></div></div>
            <div className="bo-op"><span className="bo-op-icon"><Gauge size={15} /></span><div className="bo-op-copy"><b>Technician work logged</b><span>Amin Khan · 14 jobs / Rakesh Patil · 11</span></div><div className="bo-op-value">25<small>job cards</small></div></div>
            <div className="bo-op"><span className="bo-op-icon"><Package size={15} /></span><div className="bo-op-copy"><b>Vendor inventory purchases</b><span>Shared spend, not assigned to a business</span></div><div className="bo-op-value">{fmt(257000)}<small>separate category</small></div></div>
          </div>
        </section>
      </div>

      <div className="bo-grid">
        <section className="bo-card bo-enter">
          <div className="bo-card-head"><div><h2 className="bo-section-title">Customers to keep close</h2><p className="bo-section-sub">Highest invoiced value in the selected sample period</p></div><span className="bo-tag">Business-specific</span></div>
          <div className="bo-global"><Users size={13} />Customer totals follow the selected business view and use invoice totals, not collected payments.</div>
          <div className="bo-ops">
            {(business === "AGNX"
              ? [["Aarav Mobility", "₹4,86,500", "4 invoices"], ["Studio Eleven Motors", "₹3,42,000", "3 invoices"], ["Dev Mehta", "₹2,18,500", "2 invoices"]]
              : [["Nikhil Deshmukh", "₹7,42,000", "5 invoices"], ["Rhea Kulkarni", "₹6,18,000", "4 invoices"], ["Siddharth Rao", "₹5,84,500", "4 invoices"]]
            ).map(([name, amount, count], index) => <div className="bo-op" key={name}>
              <span className="bo-op-icon" style={{ font: "700 10px var(--font-display)" }}>0{index + 1}</span>
              <div className="bo-op-copy"><b>{name}</b><span>{count}</span></div>
              <div className="bo-op-value">{amount}<small>invoiced</small></div>
            </div>)}
          </div>
        </section>
        <section className="bo-card bo-enter">
          <div className="bo-card-head"><div><h2 className="bo-section-title">Quotation pipeline</h2><p className="bo-section-sub">Current quote status · sample snapshot</p></div><span className="bo-tag">{business === "All businesses" ? "Both businesses" : business}</span></div>
          <div className="bo-global"><FileText size={13} />Quotes are separated by their business tag; sample values are pipeline amounts, not revenue.</div>
          <div className="bo-ops">
            <div className="bo-op"><span className="bo-op-icon"><FileText size={14} /></span><div className="bo-op-copy"><b>Sent · awaiting customer</b><span>Open proposals</span></div><div className="bo-op-value">{business === "AGNX" ? "4" : "11"}<small>{business === "AGNX" ? "₹3,64,000" : "₹9,48,000"}</small></div></div>
            <div className="bo-op"><span className="bo-op-icon"><Check size={14} /></span><div className="bo-op-copy"><b>Accepted</b><span>Ready to schedule</span></div><div className="bo-op-value">{business === "AGNX" ? "3" : "8"}<small>{business === "AGNX" ? "₹2,86,500" : "₹7,32,000"}</small></div></div>
            <div className="bo-op"><span className="bo-op-icon"><Clock3 size={14} /></span><div className="bo-op-copy"><b>Expired / declined</b><span>Not included in active pipeline</span></div><div className="bo-op-value">{business === "AGNX" ? "2" : "5"}<small>closed</small></div></div>
          </div>
        </section>
      </div>

      <div className="bo-insights">
        <div className="bo-insight"><span className="bo-insight-mark"><ArrowUpRight size={13} /></span><div><b>Collections are catching up</b><p>Cash receipts trail invoices by {fmt(outstanding)} in this selected window. Review partial invoices before adding new work.</p></div></div>
        <div className="bo-insight"><span className="bo-insight-mark"><CircleHelp size={13} /></span><div><b>One tagging gap to resolve</b><p>Historical expense records carry no business tag. Assign them before using business-level cost comparisons.</p></div></div>
        <div className="bo-insight"><span className="bo-insight-mark"><Package size={13} /></span><div><b>Keep stock spend separate</b><p>Shared vendor purchases are displayed independently and are not included in tagged operating expense totals.</p></div></div>
      </div>
      <footer className="bo-bottom"><span><strong>Auto Gamma Management</strong> · Analytics preview</span><span className="bo-bottom-right"><span><i className="bo-demo"><i />PROTOTYPE</i></span><span>Last updated: sample snapshot · 16 Mar 2026</span><MoreHorizontal size={15} /></span></footer>
    </div>
  </main>;
}
