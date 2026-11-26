import "./_group.css";
import { useMemo, useState } from "react";
import {
  ArrowUpRight, BadgeIndianRupee, Check, ChevronDown, ChevronRight,
  CirclePlus, Download, FileText, Filter, Layers3, Package,
  Plus, Search, SlidersHorizontal, Sparkles, Users,
} from "lucide-react";

type Sale = {
  id: string; date: string; buyer: string; phone: string; gstin: string; item: string;
  kind: "Accessory" | "PPF"; qty: string; total: number; invoice: string; payment: string;
};

const initialSales: Sale[] = [
  { id: "s1", date: "12 Aug 2026", buyer: "Shine N Glow", phone: "+91 98231 14455", gstin: "27AAXFS4921P1Z8", item: "Ceramic coating kit", kind: "Accessory", qty: "4 pcs", total: 15000, invoice: "RS-0002", payment: "UPI" },
  { id: "s2", date: "14 May 2026", buyer: "Mangesh Puri", phone: "+91 90000 00000", gstin: "27AAGPP8890K1Z3", item: "PPF Roll A · Gloss", kind: "PPF", qty: "100 sqft", total: 8500, invoice: "RS-0001", payment: "Bank transfer" },
  { id: "s3", date: "09 Aug 2026", buyer: "Shine N Glow", phone: "+91 98231 14455", gstin: "27AAXFS4921P1Z8", item: "Microfiber bundle", kind: "Accessory", qty: "12 pcs", total: 4200, invoice: "RS-0003", payment: "Cash" },
  { id: "s4", date: "06 Aug 2026", buyer: "Autoworx Studio", phone: "+91 97654 32109", gstin: "27AAEFA2186N1Z9", item: "PPF Roll C · Satin", kind: "PPF", qty: "240 sqft", total: 21600, invoice: "RS-0004", payment: "UPI" },
  { id: "s5", date: "02 Aug 2026", buyer: "Detail District", phone: "+91 98902 67440", gstin: "27AAHFD3106A1ZT", item: "Interior care set", kind: "Accessory", qty: "6 pcs", total: 7800, invoice: "RS-0005", payment: "Bank transfer" },
];
const rupees = (value: number) => `₹${value.toLocaleString("en-IN")}`;
const buyers = [
  { name: "Shine N Glow", phone: "+91 98231 14455", gstin: "27AAXFS4921P1Z8", purchases: 8, last: "12 Aug 2026", amount: 41200, initials: "SG", tint: "bg-[#e3ede7] text-[#38614d]" },
  { name: "Autoworx Studio", phone: "+91 97654 32109", gstin: "27AAEFA2186N1Z9", purchases: 5, last: "06 Aug 2026", amount: 68400, initials: "AW", tint: "bg-[#f7e8d8] text-[#9b5b27]" },
  { name: "Detail District", phone: "+91 98902 67440", gstin: "27AAHFD3106A1ZT", purchases: 3, last: "02 Aug 2026", amount: 19100, initials: "DD", tint: "bg-[#e4e9f3] text-[#495b7e]" },
  { name: "Mangesh Puri", phone: "+91 90000 00000", gstin: "27AAGPP8890K1Z3", purchases: 2, last: "14 May 2026", amount: 8500, initials: "MP", tint: "bg-[#f2e5ea] text-[#98576a]" },
];

export function SalesManagement() {
  const [sales, setSales] = useState(initialSales);
  const [query, setQuery] = useState("");
  const [type, setType] = useState("All sales");
  const [buyerFilter, setBuyerFilter] = useState<string | null>(null);
  const [activeBuyer, setActiveBuyer] = useState<string | null>(null);
  const [toast, setToast] = useState("");
  const [formBuyer, setFormBuyer] = useState("Shine N Glow");
  const [formItem, setFormItem] = useState("Ceramic coating kit");
  const [formQty, setFormQty] = useState("4");
  const [formUnitPrice, setFormUnitPrice] = useState("3750");
  const [formMode, setFormMode] = useState("UPI");
  const [gst, setGst] = useState("18");
  const buyerInfo = buyers.find((b) => b.name === formBuyer) ?? buyers[0];
  const filtered = useMemo(() => sales.filter((s) => {
    const text = `${s.buyer} ${s.phone} ${s.item} ${s.invoice}`.toLowerCase();
    return text.includes(query.toLowerCase()) && (type === "All sales" || s.kind === type) && (!buyerFilter || s.buyer === buyerFilter);
  }), [sales, query, type, buyerFilter]);
  const totalRevenue = sales.reduce((sum, sale) => sum + sale.total, 0);
  const calculated = Number(formQty || 0) * Number(formUnitPrice || 0);
  const createSale = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!formQty || Number(formQty) <= 0) return;
    const nextId = `RS-${String(sales.length + 1).padStart(4, "0")}`;
    setSales((current) => [{
      id: `s${Date.now()}`, date: "Today, 26 Aug 2026", buyer: formBuyer, phone: buyerInfo.phone,
      gstin: buyerInfo.gstin, item: formItem, kind: formItem.includes("PPF") ? "PPF" : "Accessory",
      qty: `${formQty} ${formItem.includes("PPF") ? "sqft" : "pcs"}`,
      total: Math.round(calculated * (1 + Number(gst) / 100)), invoice: nextId, payment: formMode,
    }, ...current]);
    setToast(`Sale saved · Invoice ${nextId}`);
    window.setTimeout(() => setToast(""), 3000);
  };
  const focusSaleForm = () => document.getElementById("sale-entry-form")?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <div className="min-h-screen bg-[#f4f5f1] text-[#26342f]">
      <div className="mx-auto max-w-[1480px] px-4 pb-12 pt-5 sm:px-7 lg:px-10">
        <div className="mb-7 flex items-center justify-between border-b border-[#dce2dc] pb-4">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-[#1d3932] text-[#f0bd73]"><span className="font-display text-lg font-extrabold">A</span></div>
            <div><p className="font-display text-sm font-bold tracking-[.08em] text-[#1d3932]">AUTO GAMMA</p><p className="text-[11px] text-[#78847c]">Workshop operations <span className="px-1.5">/</span> Resell</p></div>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden text-xs text-[#758178] sm:block">Pune · Main store</span>
            <div className="grid h-9 w-9 place-items-center rounded-full bg-[#dce7df] text-xs font-bold text-[#315345]">AG</div>
          </div>
        </div>

        <header className="mb-6 flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <div className="mb-2 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.17em] text-[#728078]"><span>Sales desk</span><span className="h-px w-6 bg-[#c8d1ca]" /><span>FY 2026–27</span></div>
            <h1 className="font-display text-[32px] font-bold leading-tight tracking-[-.04em] text-[#1d3932] sm:text-[40px]">Resell sales</h1>
            <p className="mt-1 text-sm text-[#77827b]">Stock out, relationships in good order.</p>
          </div>
          <button onClick={focusSaleForm} className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#c74e3b] px-5 text-sm font-bold text-white shadow-[0_4px_10px_rgba(164,61,44,.15)] transition hover:bg-[#ad402f] active:translate-y-px">
            <Plus size={17} /> Record a sale
          </button>
        </header>

        <section className="mb-5 grid gap-3 lg:grid-cols-[1fr_1fr_1.15fr]">
          <InventoryCard icon={<Package size={17} />} label="Accessories" inventory="180 products" amount="695 pcs" low="12 items low" fill="68%" tone="amber" />
          <InventoryCard icon={<Layers3 size={17} />} label="PPF rolls" inventory="62 active rolls" amount="8,258 sqft" low="3 rolls running low" fill="41%" tone="green" />
          <div className="relative overflow-hidden rounded-xl bg-[#1d3932] px-5 py-4 text-white">
            <div className="absolute -right-6 -top-12 h-40 w-40 rounded-full border border-white/10" /><div className="absolute -right-1 -top-7 h-28 w-28 rounded-full border border-white/10" />
            <div className="relative flex h-full items-center justify-between gap-4">
              <div><div className="flex items-center gap-2 text-[11px] font-semibold text-[#c4d0c7]"><BadgeIndianRupee size={15} /> SALES THIS MONTH</div><p className="mt-2 font-display text-[28px] font-bold tracking-tight">{rupees(71500)}</p><p className="mt-1 text-[11px] text-[#a9b9ae]">Across 6 invoices <span className="ml-1 text-[#9fd1a8]">↑ 12.4%</span></p></div>
              <div className="grid h-12 w-12 shrink-0 place-items-center rounded-full border border-white/15 bg-white/5"><ArrowUpRight size={22} className="text-[#f0bd73]" /></div>
            </div>
          </div>
        </section>

        <section className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
          <Metric label="Recorded sales" value={String(sales.length)} caption="All time" icon={<FileText size={15} />} />
          <Metric label="Total revenue" value={rupees(totalRevenue)} caption="From resell invoices" icon={<BadgeIndianRupee size={15} />} />
          <Metric label="Accessory sales" value={String(sales.filter((s) => s.kind === "Accessory").length)} caption="Products & kits" icon={<Package size={15} />} />
          <Metric label="PPF sales" value={String(sales.filter((s) => s.kind === "PPF").length)} caption="By sqft" icon={<Layers3 size={15} />} />
        </section>

        <form id="sale-entry-form" onSubmit={createSale} className="mb-6 scroll-mt-5 overflow-hidden rounded-xl border border-[#d9e2d9] bg-[#fffefa] shadow-[0_5px_18px_rgba(35,53,43,.055)]">
          <div className="flex flex-col justify-between gap-3 border-b border-[#e7ebe5] bg-[#f8f9f5] px-5 py-4 sm:flex-row sm:items-center">
            <div><p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#bf5542]">Quick entry · RS-{String(sales.length + 1).padStart(4, "0")}</p><h2 className="mt-1 font-display text-xl font-bold text-[#233a31]">Record a sale</h2><p className="mt-0.5 text-xs text-[#859087]">Saved buyer details carry forward. Stock and invoice stay on this record.</p></div>
            <div className="flex flex-wrap gap-2 text-[10px]"><span className="rounded-md border border-[#e2e8e0] bg-white px-2.5 py-1.5 text-[#68776d]">Accessory stock <b className="ml-1 text-[#405b49]">695 pcs</b></span><span className="rounded-md border border-[#e2e8e0] bg-white px-2.5 py-1.5 text-[#68776d]">PPF stock <b className="ml-1 text-[#405b49]">8,258 sqft</b></span></div>
          </div>
          <div className="grid gap-x-3 gap-y-3 p-4 sm:grid-cols-2 lg:grid-cols-4 lg:p-5">
            <FormField label="Saved buyer"><select value={formBuyer} onChange={(e) => setFormBuyer(e.target.value)} className="field-select">{buyers.map((b) => <option key={b.name}>{b.name}</option>)}</select></FormField>
            <FormField label="Sale date"><input className="field-input" type="date" defaultValue="2026-08-26" /></FormField>
            <FormField label="Buyer phone"><input className="field-input" value={buyerInfo.phone} readOnly /></FormField>
            <FormField label="Buyer GSTIN"><input className="field-input" value={buyerInfo.gstin} readOnly /></FormField>
            <FormField label="Stock item"><select value={formItem} onChange={(e) => setFormItem(e.target.value)} className="field-select"><option>Ceramic coating kit</option><option>Microfiber bundle</option><option>Interior care set</option><option>PPF Roll A · Gloss</option><option>PPF Roll B · Gloss</option><option>PPF Roll C · Satin</option></select></FormField>
            <FormField label={formItem.includes("PPF") ? "Quantity (sqft)" : "Quantity (pcs)"}><input value={formQty} onChange={(e) => setFormQty(e.target.value)} className="field-input" type="number" min="1" /></FormField>
            <FormField label="Unit price (₹)"><input value={formUnitPrice} onChange={(e) => setFormUnitPrice(e.target.value)} className="field-input" type="number" min="0" /></FormField>
            <FormField label="Payment mode"><select value={formMode} onChange={(e) => setFormMode(e.target.value)} className="field-select"><option>UPI</option><option>Cash</option><option>Bank transfer</option><option>Card</option><option>Credit</option></select></FormField>
            <FormField label="GST"><select value={gst} onChange={(e) => setGst(e.target.value)} className="field-select"><option value="0">No GST</option><option value="5">5% GST</option><option value="12">12% GST</option><option value="18">18% GST</option><option value="28">28% GST</option></select></FormField>
            <FormField label="Notes"><input className="field-input" placeholder="Optional invoice note" /></FormField>
            <div className="flex items-center justify-between rounded-lg bg-[#edf3ed] px-3 py-2 sm:col-span-2 lg:col-span-1"><span><span className="block text-[9px] font-semibold uppercase tracking-wider text-[#718175]">Total · incl. {gst}% GST</span><span className="mt-0.5 block text-[9px] text-[#94a097]">{formQty || "0"} × {rupees(Number(formUnitPrice || 0))}</span></span><strong className="font-display text-lg text-[#28503a]">{rupees(Math.round(calculated * (1 + Number(gst) / 100)))}</strong></div>
            <div className="flex items-center lg:justify-end"><button type="submit" className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-md bg-[#c74e3b] px-5 text-xs font-bold text-white hover:bg-[#ad402f] lg:w-auto"><Check size={14} /> Save sale & invoice</button></div>
          </div>
        </form>

        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_310px]">
          <main className="min-w-0 overflow-hidden rounded-xl border border-[#dfe4de] bg-[#fffefa] shadow-[0_3px_14px_rgba(35,53,43,.035)]">
            <div className="flex flex-col gap-4 border-b border-[#e7ebe5] px-4 py-4 sm:px-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div><h2 className="font-display text-lg font-bold text-[#233b32]">Sales register</h2><p className="mt-0.5 text-xs text-[#879189]">Buyer, stock and invoice in one place</p></div>
                <button className="inline-flex items-center gap-2 rounded-md border border-[#dce3dc] px-3 py-2 text-xs font-semibold text-[#53645a] hover:bg-[#f5f7f2]"><Download size={14} /> Export</button>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <div className="relative min-w-0 flex-1">
                  <Search size={16} className="absolute left-3 top-[11px] text-[#89958b]" />
                  <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search buyer, product or invoice…" className="h-9 w-full rounded-md border border-[#dfe5de] bg-white pl-9 pr-3 text-xs outline-none placeholder:text-[#a4ada5] focus:border-[#789787] focus:ring-2 focus:ring-[#dce9df]" />
                </div>
                <select value={type} onChange={(e) => setType(e.target.value)} className="h-9 rounded-md border border-[#dfe5de] bg-white px-3 text-xs text-[#53645a] outline-none focus:border-[#789787]">
                  <option>All sales</option><option>Accessory</option><option>PPF</option>
                </select>
                <button onClick={() => setBuyerFilter(buyerFilter ? null : "Shine N Glow")} className={`inline-flex h-9 items-center justify-center gap-2 rounded-md border px-3 text-xs font-semibold ${buyerFilter ? "border-[#aac5b3] bg-[#eff5ef] text-[#305d46]" : "border-[#dfe5de] bg-white text-[#68766c]"}`}><Filter size={14} />{buyerFilter ? "Shine N Glow" : "Buyer"}<ChevronDown size={13} /></button>
              </div>
              <div className="flex gap-5 overflow-x-auto text-xs font-semibold">
                {["All sales", "Accessories", "PPF rolls"].map((tab) => {
                  const normalized = tab === "Accessories" ? "Accessory" : tab === "PPF rolls" ? "PPF" : "All sales";
                  return <button key={tab} onClick={() => setType(normalized)} className={`relative whitespace-nowrap pb-0.5 ${type === normalized ? "text-[#bd4938] after:absolute after:-bottom-[17px] after:left-0 after:h-[2px] after:w-full after:bg-[#c74e3b]" : "text-[#89948c] hover:text-[#4c5d52]"}`}>{tab}</button>;
                })}
                <span className="ml-auto hidden items-center gap-1 text-[10px] font-medium text-[#929c94] sm:flex"><SlidersHorizontal size={12} /> Sorted by recent</span>
              </div>
            </div>
            <div className="hidden grid-cols-[1fr_1.55fr_1.7fr_.75fr_1fr_.85fr] gap-3 bg-[#f7f8f4] px-5 py-2.5 text-[9px] font-bold uppercase tracking-[.13em] text-[#8c978f] md:grid">
              <span>Date</span><span>Buyer</span><span>Item sold</span><span>Qty</span><span>Total</span><span>Invoice</span>
            </div>
            <div>
              {filtered.map((sale) => <div key={sale.id} onClick={() => setActiveBuyer(sale.buyer)} className="grid cursor-pointer grid-cols-[1fr_auto] gap-2 border-t border-[#edf0eb] px-4 py-3.5 transition hover:bg-[#fafbf7] sm:px-5 md:grid-cols-[1fr_1.55fr_1.7fr_.75fr_1fr_.85fr] md:items-center md:gap-3">
                <div className="text-[11px] text-[#758178] md:text-xs">{sale.date.replace(" 2026", "")}</div>
                <div className="row-span-2 min-w-0 md:row-span-1"><p className="truncate text-xs font-bold text-[#31473b]">{sale.buyer}</p><p className="mt-0.5 text-[10px] text-[#9aa39c] md:hidden">{sale.phone}</p></div>
                <div className="col-span-2 flex min-w-0 items-center gap-2.5 md:col-span-1">
                  <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${sale.kind === "PPF" ? "bg-[#e8eee8] text-[#4f7660]" : "bg-[#f8eee1] text-[#a16b31]"}`}>{sale.kind === "PPF" ? <Layers3 size={15} /> : <Package size={15} />}</span>
                  <span className="min-w-0"><span className="block truncate text-xs font-semibold text-[#4b5b50]">{sale.item}</span><span className="mt-0.5 block text-[9px] text-[#9aa39c]">{sale.kind}</span></span>
                </div>
                <div className="text-xs text-[#647168]">{sale.qty}</div>
                <div className="text-xs font-bold text-[#30473a]">{rupees(sale.total)}</div>
                <div className="col-span-2 flex items-center justify-between gap-2 md:col-span-1"><span className="rounded bg-[#f5f6f2] px-2 py-1 font-mono text-[10px] font-semibold text-[#738077]">{sale.invoice}</span><button onClick={(e) => { e.stopPropagation(); setToast(`${sale.invoice} · ${sale.buyer} · ${rupees(sale.total)}`); window.setTimeout(() => setToast(""), 2800); }} className="rounded p-1.5 text-[#89958b] hover:bg-[#edf2ec] hover:text-[#415c49]" aria-label={`View ${sale.invoice}`}><FileText size={15} /></button></div>
              </div>)}
              {filtered.length === 0 && <div className="px-5 py-14 text-center"><Search size={22} className="mx-auto mb-3 text-[#a9b3aa]" /><p className="text-sm font-semibold text-[#526357]">No sales match that search</p><p className="mt-1 text-xs text-[#929d94]">Try another buyer, product or invoice number.</p></div>}
            </div>
            <div className="flex items-center justify-between border-t border-[#edf0eb] px-5 py-3 text-[10px] text-[#8a958d]"><span>Showing {filtered.length} of {sales.length} sales</span><span className="flex items-center gap-1">Updated just now <Check size={12} className="text-[#679074]" /></span></div>
          </main>

          <aside className="overflow-hidden rounded-xl border border-[#dfe4de] bg-[#fffefa] shadow-[0_3px_14px_rgba(35,53,43,.035)]">
            <div className="flex items-center justify-between border-b border-[#e8ece6] px-4 py-4">
              <div><div className="flex items-center gap-2"><Users size={16} className="text-[#557564]" /><h2 className="font-display text-base font-bold text-[#263e33]">Buyer book</h2></div><p className="mt-1 text-[10px] text-[#909a92]">Repeat buyers, remembered</p></div>
              <button onClick={focusSaleForm} className="rounded-md p-1.5 text-[#7c8b80] hover:bg-[#f0f4ee]" aria-label="Go to sale form"><CirclePlus size={17} /></button>
            </div>
            <div className="p-2">
              {buyers.map((buyer) => <button key={buyer.name} onClick={() => setActiveBuyer(activeBuyer === buyer.name ? null : buyer.name)} className={`mb-1 w-full rounded-lg p-3 text-left transition ${activeBuyer === buyer.name ? "bg-[#edf3ed]" : "hover:bg-[#f7f8f4]"}`}>
                <div className="flex items-center gap-2.5">
                  <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-[10px] font-bold ${buyer.tint}`}>{buyer.initials}</span>
                  <span className="min-w-0 flex-1"><span className="block truncate text-xs font-bold text-[#364a3d]">{buyer.name}</span><span className="mt-0.5 block truncate text-[10px] text-[#929d94]">{buyer.phone}</span></span>
                  <ChevronRight size={14} className={`text-[#a0aaa1] transition ${activeBuyer === buyer.name ? "rotate-90" : ""}`} />
                </div>
                {activeBuyer === buyer.name ? <div className="ml-[46px] mt-3 border-t border-[#dce6dc] pt-2.5">
                  <p className="text-[9px] font-bold uppercase tracking-wider text-[#87958a]">Buyer details</p>
                  <p className="mt-1 text-[10px] text-[#57685c]">{buyer.gstin}</p>
                  <div className="mt-2 flex justify-between text-[10px]"><span className="text-[#89958c]">Lifetime spend</span><b className="text-[#375542]">{rupees(buyer.amount)}</b></div>
                  <div className="mt-1 flex justify-between text-[10px]"><span className="text-[#89958c]">Last purchase</span><span className="text-[#58695c]">{buyer.last}</span></div>
                  <div className="mt-1 flex justify-between text-[10px]"><span className="text-[#89958c]">Sales on record</span><span className="text-[#58695c]">{buyer.purchases} invoices</span></div>
                  <button onClick={(e) => { e.stopPropagation(); setFormBuyer(buyer.name); focusSaleForm(); }} className="mt-3 w-full rounded-md border border-[#b7cbbd] py-2 text-[10px] font-bold text-[#42634e] hover:bg-white">Use buyer for sale</button>
                </div> : <div className="ml-[46px] mt-1.5 flex items-center justify-between text-[9px] text-[#929d94]"><span>{buyer.purchases} purchases</span><span>Last {buyer.last.split(" ")[0]} {buyer.last.split(" ")[1]}</span></div>}
              </button>)}
            </div>
            <button onClick={() => setBuyerFilter(buyerFilter ? null : "Shine N Glow")} className="flex w-full items-center justify-between border-t border-[#e8ece6] px-4 py-3 text-[10px] font-bold text-[#557564] hover:bg-[#f7f8f4]">Browse all buyers <ChevronRight size={14} /></button>
            <div className="mx-3 mb-3 rounded-lg bg-[#f4f5ef] p-3">
              <div className="flex items-center gap-2 text-[10px] font-bold text-[#64776a]"><Sparkles size={13} className="text-[#bf8a43]" /> Stock at a glance</div>
              <div className="mt-2 flex items-center justify-between text-[10px]"><span className="text-[#78857b]">PPF Roll B · Gloss</span><span className="font-semibold text-[#b77534]">84 sqft left</span></div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#dfe5dc]"><div className="h-full w-[24%] rounded-full bg-[#d3a15f]" /></div>
            </div>
          </aside>
        </div>
      </div>

      {toast && <div className="fixed bottom-5 left-1/2 z-[60] -translate-x-1/2 rounded-lg bg-[#233d32] px-4 py-3 text-xs font-semibold text-white shadow-xl">{toast}</div>}
      <style>{`
        .field-input,.field-select{height:40px;width:100%;border:1px solid #dfe5de;border-radius:6px;background:#fff;padding:0 11px;font-size:12px;color:#45574b;outline:none}
        .field-input::placeholder{color:#a4ada5}.field-input:focus,.field-select:focus{border-color:#789787;box-shadow:0 0 0 2px #dce9df}
      `}</style>
    </div>
  );
}

function InventoryCard({ icon, label, inventory, amount, low, fill, tone }: { icon: React.ReactNode; label: string; inventory: string; amount: string; low: string; fill: string; tone: "amber" | "green" }) {
  return <div className="rounded-xl border border-[#dfe4de] bg-[#fffefa] p-4 shadow-[0_3px_14px_rgba(35,53,43,.035)]">
    <div className="flex items-center gap-2"><span className="text-[#688072]">{icon}</span><span className="text-xs font-bold text-[#425448]">{label}</span><span className="ml-auto text-[10px] text-[#9aa39b]">IN STOCK</span></div>
    <div className="mt-3 flex items-end justify-between"><div><span className="text-[10px] text-[#929c94]">{inventory}</span><p className="font-display text-[22px] font-bold leading-tight text-[#2a4035]">{amount}</p></div><div className="text-right"><p className={`text-[10px] font-semibold ${tone === "amber" ? "text-[#b47b3c]" : "text-[#708b73]"}`}>{low}</p><p className="mt-1 text-[9px] text-[#a1aaa2]">Across active stock</p></div></div>
    <div className="mt-3 h-1 overflow-hidden rounded-full bg-[#edf0eb]"><div style={{ width: fill }} className={`h-full rounded-full ${tone === "amber" ? "bg-[#d1a161]" : "bg-[#789783]"}`} /></div>
  </div>;
}

function Metric({ label, value, caption, icon }: { label: string; value: string; caption: string; icon: React.ReactNode }) {
  return <div className="rounded-xl border border-[#dfe4de] bg-[#fffefa] px-4 py-3 shadow-[0_3px_14px_rgba(35,53,43,.025)]">
    <div className="flex items-center justify-between"><span className="text-[10px] font-semibold uppercase tracking-[.11em] text-[#8a958d]">{label}</span><span className="text-[#839689]">{icon}</span></div>
    <div className="mt-1 flex items-baseline gap-2"><strong className="font-display text-[22px] font-bold tracking-tight text-[#2b4135]">{value}</strong>{label === "Total revenue" && <ArrowUpRight size={14} className="text-[#68916f]" />}</div>
    <p className="mt-0.5 text-[10px] text-[#9aa39b]">{caption}</p>
  </div>;
}

function FormField({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block space-y-1.5 text-[10px] font-bold uppercase tracking-[.06em] text-[#758278]">{label}{children}</label>;
}
