import "./_group.css";
import { AlertTriangle, FileText, Layers, Package, Pencil, Plus, Search, ShoppingCart, Trash2 } from "lucide-react";

const sales = [
  { date: "12 Aug 26", buyer: "Shine N Glow", phone: "9823114455", item: "Ceramic coating kit", type: "Accessory", qty: "4 pcs", amount: "₹15,000", invoice: "RS-0002" },
  { date: "14 May 26", buyer: "Mangesh Puri", phone: "9000000000", item: "PPF Roll A", type: "PPF", qty: "100 sqft", amount: "₹8,500", invoice: "RS-0001" },
];

export function Current() {
  return (
    <div className="min-h-screen bg-slate-50 p-7 text-slate-800">
      <div className="mx-auto max-w-[1180px] space-y-5">
        <header className="flex items-center justify-between">
          <div><h1 className="text-3xl font-bold">Resell</h1><p className="mt-1 text-sm text-slate-500">Sell accessories and PPF rolls to other companies</p></div>
          <button className="rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white"><Plus className="mr-2 inline h-4 w-4" />New Resell Sale</button>
        </header>
        <div className="grid grid-cols-2 gap-4">
          <Inventory title="Accessories Inventory" icon={<Package className="h-4 w-4" />} detail="180 products · 695 pcs total" warning="55 items out of stock" />
          <Inventory title="PPF Rolls Inventory" icon={<Layers className="h-4 w-4" />} detail="62 active rolls · 8,258 sqft total" warning="3 rolls low on stock" />
        </div>
        <div className="grid grid-cols-4 gap-3">
          <Stat label="Total Sales" value="2" />
          <Stat label="Total Revenue" value="₹23,500" />
          <Stat label="Accessory Sales" value="1" />
          <Stat label="PPF Sales" value="1" />
        </div>
        <section className="rounded-xl border bg-white shadow-sm">
          <div className="flex items-center gap-3 border-b p-4">
            <div className="relative flex-1"><Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" /><input className="w-full rounded-md border px-9 py-2 text-sm" placeholder="Search buyer, product, invoice…" /></div>
            <button className="rounded-md border px-3 py-2 text-sm">All Items</button><button className="rounded-md border px-3 py-2 text-sm">All Payments</button>
          </div>
          <div className="grid grid-cols-[1fr_1.4fr_0.8fr_1.5fr_0.8fr_1fr_1fr_0.8fr] gap-2 bg-slate-50 px-4 py-3 text-[10px] font-bold uppercase text-slate-500">
            <span>Date</span><span>Buyer</span><span>Type</span><span>Item</span><span>Qty</span><span>Total</span><span>Invoice</span><span>Actions</span>
          </div>
          {sales.map((sale) => <div key={sale.invoice} className="grid grid-cols-[1fr_1.4fr_0.8fr_1.5fr_0.8fr_1fr_1fr_0.8fr] items-center gap-2 border-t px-4 py-4 text-xs">
            <span>{sale.date}</span><span className="font-semibold">{sale.buyer}<small className="block font-normal text-slate-400">{sale.phone}</small></span><span>{sale.type}</span><span>{sale.item}</span><span>{sale.qty}</span><span className="font-bold">{sale.amount}</span><span className="text-red-600">{sale.invoice}</span><span className="flex gap-2"><FileText className="h-4 w-4 text-red-500" /><Pencil className="h-4 w-4 text-slate-400" /><Trash2 className="h-4 w-4 text-slate-400" /></span>
          </div>)}
        </section>
      </div>
      <div className="fixed inset-0 grid place-items-center bg-black/60 p-5">
        <div className="max-h-[88vh] w-[580px] overflow-auto rounded-xl bg-white p-6 shadow-2xl">
          <div className="mb-5 flex items-center justify-between"><h2 className="text-lg font-bold"><ShoppingCart className="mr-2 inline h-4 w-4 text-red-500" />New Resell Sale</h2><span className="text-slate-400">×</span></div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Item Type" value="Accessory  |  PPF Roll" /><Field label="Date" value="26/11/2026" />
            <Field label="Buyer Phone" value="9876543210" /><Field label="Buyer Name / Company" value="Company or supplier name" />
            <Field label="Buyer GSTIN" value="22AAAAA0000A1Z5" /><Field label="Select Accessory" value="Choose an accessory…" />
            <Field label="Quantity (pcs)" value="0" /><Field label="Unit Price (₹)" value="0" />
            <div className="col-span-2 rounded-lg border p-4"><p className="mb-2 text-[10px] font-bold uppercase text-slate-400">GST & Invoice</p><div className="grid grid-cols-3 gap-2"><button className="rounded-md border border-red-300 bg-red-50 py-2 text-xs text-red-600">No GST</button><button className="rounded-md border py-2 text-xs">Internal</button><button className="rounded-md border py-2 text-xs">External</button></div></div>
            <Field label="Payment Mode" value="Cash" /><Field label="Notes" value="Additional details…" />
          </div>
          <div className="mt-5 flex justify-end"><button className="rounded-md bg-red-600 px-5 py-2.5 text-sm font-semibold text-white">Create Resell Sale</button></div>
          <p className="mt-3 flex items-center gap-1 text-[10px] text-amber-700"><AlertTriangle className="h-3 w-3" />Buyer information is entered again in this sale popup.</p>
        </div>
      </div>
    </div>
  );
}

function Inventory({ title, icon, detail, warning }: { title: string; icon: React.ReactNode; detail: string; warning: string }) {
  return <div className="rounded-xl border bg-white p-4 shadow-sm"><div className="mb-3 flex items-center gap-2 font-semibold">{icon}{title}<span className="ml-auto text-xs font-normal text-slate-400">View All</span></div><div className="grid grid-cols-3 rounded-lg bg-slate-50 p-3 text-center"><div><b>180</b><small className="block text-[9px] text-slate-400">PRODUCTS</small></div><div><b>695</b><small className="block text-[9px] text-slate-400">TOTAL QTY</small></div><div><b className="text-amber-600">12</b><small className="block text-[9px] text-slate-400">LOW STOCK</small></div></div><p className="mt-3 text-[10px] text-slate-500">{detail} · <span className="text-amber-700">{warning}</span></p></div>;
}

function Stat({ label, value }: { label: string; value: string }) {
  return <div className="rounded-xl border bg-white p-4"><p className="text-xl font-bold">{value}</p><p className="text-[10px] uppercase tracking-wide text-slate-400">{label}</p></div>;
}

function Field({ label, value }: { label: string; value: string }) {
  return <label className="block space-y-1 text-xs font-medium">{label}<div className="rounded-md border px-3 py-2.5 font-normal text-slate-400">{value}</div></label>;
}
