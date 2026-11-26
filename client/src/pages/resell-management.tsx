import { Layout } from "@/components/layout/layout";
import { PAYMENT_METHODS } from "@shared/payment-methods";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ConfirmActionDialog } from "@/components/confirm-action-dialog";
import {
  ArrowUpRight, CalendarDays, FileText, IndianRupee, Layers, Package,
  Pencil, Plus, Search, ShoppingCart, Trash2, Users, X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import type { AccessoryMaster, PPFMaster, ResellOrder } from "@shared/schema";
import {
  CreateResellForm, EditResellDialog, InventoryOverview, ResellInvoiceDialog,
  type ResellBuyerProfile,
} from "@/pages/resell";

const PAYMENT_MODES = [...PAYMENT_METHODS, "Cheque", "Credit"];
const PAGE_SIZE = 10;

function formatCurrency(value: number) {
  return `₹${(Number(value) || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

function getOrderTotal(order: ResellOrder) {
  if (order.grandTotal > 0) return order.grandTotal;
  const gst = order.gstType && order.gstType !== "None"
    ? Math.round(order.totalAmount * (order.gstPercentage || 0) / 100)
    : 0;
  return order.totalAmount + gst;
}

function getOrderItem(order: ResellOrder) {
  return order.itemType === "Accessory"
    ? { name: order.accessoryName || "Accessory", detail: order.accessoryCategory, quantity: `${order.quantity} pcs` }
    : { name: order.ppfRollName || "PPF roll", detail: order.ppfBrandName, quantity: `${order.sqft} sqft` };
}

function SalesTable({
  orders, loading, emptyText, onInvoice, onEdit, onDelete,
}: {
  orders: ResellOrder[];
  loading?: boolean;
  emptyText: string;
  onInvoice: (order: ResellOrder) => void;
  onEdit: (order: ResellOrder) => void;
  onDelete: (order: ResellOrder) => void;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[980px] border-collapse text-left">
        <thead className="bg-muted/50 text-[10px] uppercase tracking-wide text-muted-foreground">
          <tr>
            <th className="px-4 py-3 font-semibold">Date</th>
            <th className="px-4 py-3 font-semibold">Buyer</th>
            <th className="px-4 py-3 font-semibold">Item sold</th>
            <th className="px-4 py-3 font-semibold">Quantity</th>
            <th className="px-4 py-3 font-semibold">Unit price</th>
            <th className="px-4 py-3 font-semibold">GST</th>
            <th className="px-4 py-3 font-semibold">Total</th>
            <th className="px-4 py-3 font-semibold">Payment / invoice</th>
            <th className="px-4 py-3 text-right font-semibold">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border/60">
          {loading ? (
            <tr><td colSpan={9} className="px-4 py-14 text-center text-sm text-muted-foreground">Loading resell sales…</td></tr>
          ) : orders.length === 0 ? (
            <tr><td colSpan={9} className="px-4 py-14 text-center text-sm text-muted-foreground">{emptyText}</td></tr>
          ) : orders.map(order => {
            const item = getOrderItem(order);
            const gstLabel = order.gstType && order.gstType !== "None" && order.gstPercentage
              ? `${order.gstType === "Internal" ? "CGST + SGST" : "IGST"} · ${order.gstPercentage}%`
              : "No GST";
            return (
              <tr key={order.id} data-testid={`row-resell-${order.id}`} className="transition-colors hover:bg-muted/25">
                <td className="whitespace-nowrap px-4 py-3.5 text-xs text-muted-foreground">
                  {new Date(`${order.date}T00:00:00`).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}
                </td>
                <td className="px-4 py-3.5">
                  <p className="max-w-44 truncate text-xs font-semibold">{order.buyerName}</p>
                  <p className="mt-0.5 text-[10px] text-muted-foreground">{order.buyerPhone || "Phone not recorded"}</p>
                </td>
                <td className="px-4 py-3.5">
                  <div className="flex items-center gap-2">
                    <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${order.itemType === "PPF" ? "bg-violet-50 text-violet-700" : "bg-blue-50 text-blue-700"}`}>
                      {order.itemType === "PPF" ? <Layers className="h-4 w-4" /> : <Package className="h-4 w-4" />}
                    </span>
                    <span className="min-w-0">
                      <span className="block max-w-48 truncate text-xs font-medium">{item.name}</span>
                      <span className="block truncate text-[10px] text-muted-foreground">{item.detail || order.itemType}</span>
                    </span>
                  </div>
                </td>
                <td className="whitespace-nowrap px-4 py-3.5 text-xs font-medium">{item.quantity}</td>
                <td className="whitespace-nowrap px-4 py-3.5 text-xs">{formatCurrency(order.unitPrice)}</td>
                <td className="whitespace-nowrap px-4 py-3.5 text-[10px] text-muted-foreground">{gstLabel}</td>
                <td className="whitespace-nowrap px-4 py-3.5 text-xs font-bold">{formatCurrency(getOrderTotal(order))}</td>
                <td className="px-4 py-3.5">
                  <span className={`inline-flex rounded-full px-2 py-1 text-[10px] font-semibold ${order.paymentMode === "Credit" ? "bg-amber-50 text-amber-800" : "bg-emerald-50 text-emerald-800"}`}>{order.paymentMode || "Cash"}</span>
                  <span className="mt-1 block font-mono text-[10px] text-muted-foreground">{order.invoiceNo || "Invoice pending"}</span>
                </td>
                <td className="px-4 py-3.5">
                  <div className="flex justify-end gap-1">
                    <Button variant="ghost" size="icon" className="h-8 w-8" title="View invoice" aria-label={`View invoice ${order.invoiceNo || ""}`} onClick={() => onInvoice(order)}>
                      <FileText className="h-4 w-4 text-primary" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8" title="Edit sale" aria-label="Edit sale" onClick={() => onEdit(order)}>
                      <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8" title="Delete sale and return stock" aria-label="Delete sale and return stock" onClick={() => onDelete(order)}>
                      <Trash2 className="h-3.5 w-3.5 text-destructive" />
                    </Button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default function ResellManagementPage() {
  const { toast } = useToast();
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [buyerPrefill, setBuyerPrefill] = useState<ResellBuyerProfile | null>(null);
  const [editOrder, setEditOrder] = useState<ResellOrder | null>(null);
  const [invoiceOrder, setInvoiceOrder] = useState<ResellOrder | null>(null);
  const [orderToDelete, setOrderToDelete] = useState<ResellOrder | null>(null);
  const [activeTab, setActiveTab] = useState<"sales" | "buyers">("sales");
  const [activeBuyerKey, setActiveBuyerKey] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filterType, setFilterType] = useState("all");
  const [filterPayment, setFilterPayment] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);

  const { data: orders = [], isLoading: ordersLoading, isError: ordersError } = useQuery<ResellOrder[]>({
    queryKey: ["/api/resell"],
  });
  const { data: accessories = [], isLoading: accLoading, isError: accessoriesError } = useQuery<AccessoryMaster[]>({
    queryKey: ["/api/masters/accessories"],
  });
  const { data: ppfs = [], isLoading: ppfLoading, isError: ppfError } = useQuery<PPFMaster[]>({
    queryKey: ["/api/masters/ppf"],
  });

  const buyers = useMemo(() => {
    const map = new Map<string, ResellBuyerProfile>();
    const orderedSales = [...orders].sort((a, b) => (b.date || "").localeCompare(a.date || ""));
    for (const order of orderedSales) {
      const phone = (order.buyerPhone || "").replace(/\D/g, "");
      const key = phone ? `phone:${phone}` : `name:${order.buyerName.trim().toLowerCase()}`;
      let buyer = map.get(key);
      if (!buyer) {
        buyer = {
          key, name: order.buyerName, phone: order.buyerPhone || "", gstin: order.buyerGstin || "",
          sales: [], totalValue: 0, lastSale: order.date,
        };
        map.set(key, buyer);
      }
      buyer.sales.push(order);
      buyer.totalValue += getOrderTotal(order);
      if ((order.date || "") > buyer.lastSale) {
        buyer.lastSale = order.date;
        buyer.name = order.buyerName;
        buyer.phone = order.buyerPhone || buyer.phone;
        buyer.gstin = order.buyerGstin || buyer.gstin;
      }
    }
    return Array.from(map.values()).sort((a, b) => b.lastSale.localeCompare(a.lastSale));
  }, [orders]);

  const normalizedSearch = search.trim().toLowerCase();
  const filteredOrders = useMemo(() => [...orders]
    .filter(order => {
      const item = getOrderItem(order);
      const searchable = [
        order.buyerName, order.buyerPhone, order.buyerGstin, item.name, item.detail,
        order.invoiceNo, order.paymentMode, order.itemType,
      ].join(" ").toLowerCase();
      return (!normalizedSearch || searchable.includes(normalizedSearch))
        && (filterType === "all" || order.itemType === filterType)
        && (filterPayment === "all" || order.paymentMode === filterPayment)
        && (!dateFrom || order.date >= dateFrom)
        && (!dateTo || order.date <= dateTo);
    })
    .sort((a, b) => (b.date || "").localeCompare(a.date || "") || (b.createdAt || "").localeCompare(a.createdAt || "")),
  [orders, normalizedSearch, filterType, filterPayment, dateFrom, dateTo]);

  const filteredBuyers = useMemo(() => buyers.filter(buyer => {
    if (!normalizedSearch) return true;
    const searchable = [buyer.name, buyer.phone, buyer.gstin, ...buyer.sales.flatMap((order: ResellOrder) => {
      const item = getOrderItem(order);
      return [item.name, item.detail, order.invoiceNo];
    })].join(" ").toLowerCase();
    return searchable.includes(normalizedSearch);
  }), [buyers, normalizedSearch]);

  const activeBuyer = buyers.find(buyer => buyer.key === activeBuyerKey) ?? null;
  const buyerHistory = activeBuyer
    ? [...activeBuyer.sales].sort((a, b) => (b.date || "").localeCompare(a.date || ""))
    : [];
  const paginatedOrders = filteredOrders.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const totalValue = orders.reduce((sum, order) => sum + getOrderTotal(order), 0);
  const totalAccessorySales = orders.filter(order => order.itemType === "Accessory").length;
  const totalPpfSales = orders.filter(order => order.itemType === "PPF").length;
  const clearFilters = () => {
    setSearch("");
    setFilterType("all");
    setFilterPayment("all");
    setDateFrom("");
    setDateTo("");
    setPage(1);
  };

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiRequest("DELETE", `/api/resell/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/resell"] });
      queryClient.invalidateQueries({ queryKey: ["/api/masters/accessories"] });
      queryClient.invalidateQueries({ queryKey: ["/api/masters/ppf"] });
      toast({ title: "Sale deleted and inventory returned" });
    },
    onError: (error: any) => toast({ title: error?.message || "Failed to delete sale", variant: "destructive" }),
  });

  return (
    <Layout>
      <div className="mx-auto max-w-[1500px] space-y-6 p-4 sm:p-6 lg:p-8">
        <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <div className="mb-2 text-[10px] font-semibold uppercase tracking-[.16em] text-muted-foreground">Inventory sales <span className="px-1">/</span> Buyer management</div>
            <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">Resell sales</h1>
            <p className="mt-1 text-sm text-muted-foreground">Manage stock sold to other stores, buyer details and invoices in one place.</p>
          </div>
          <Button data-testid="button-new-resell" onClick={() => {
            if (!isCreateOpen) {
              setBuyerPrefill(null);
              setIsCreateOpen(true);
            } else {
              document.getElementById("resell-sale-form")?.scrollIntoView({ behavior: "smooth", block: "start" });
            }
          }}>
            {isCreateOpen ? <ArrowUpRight className="mr-2 h-4 w-4" /> : <Plus className="mr-2 h-4 w-4" />}
            {isCreateOpen ? "Go to sale form" : "Record a sale"}
          </Button>
        </header>

        <CreateResellForm
          open={isCreateOpen}
          onClose={() => { setIsCreateOpen(false); setBuyerPrefill(null); }}
          accessories={accessories}
          ppfs={ppfs}
          buyers={buyers}
          prefillBuyer={buyerPrefill}
        />

        {(accLoading || ppfLoading) ? (
          <div className="grid gap-4 lg:grid-cols-2">
            {[1, 2].map(index => <div key={index} className="h-40 animate-pulse rounded-xl border bg-card" />)}
          </div>
        ) : accessoriesError || ppfError ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            Inventory could not be loaded. Resell records are still available, but please reload before recording a sale.
          </div>
        ) : (
          <InventoryOverview accessories={accessories} ppfs={ppfs} />
        )}

        <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[
            { label: "Recorded sales", value: String(orders.length), icon: ShoppingCart, tone: "bg-blue-50 text-blue-700", caption: "All recorded transactions" },
            { label: "Resell value", value: formatCurrency(totalValue), icon: IndianRupee, tone: "bg-emerald-50 text-emerald-700", caption: "Invoice totals including GST" },
            { label: "Accessory sales", value: String(totalAccessorySales), icon: Package, tone: "bg-orange-50 text-orange-700", caption: "Accessory transactions" },
            { label: "PPF sales", value: String(totalPpfSales), icon: Layers, tone: "bg-violet-50 text-violet-700", caption: "Roll and sqft transactions" },
          ].map(metric => (
            <div key={metric.label} className="flex min-w-0 items-center gap-3 rounded-xl border bg-card p-4 shadow-sm">
              <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-lg ${metric.tone}`}><metric.icon className="h-4 w-4" /></span>
              <div className="min-w-0">
                <p className="truncate text-lg font-bold">{metric.value}</p>
                <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{metric.label}</p>
                <p className="mt-0.5 hidden text-[10px] text-muted-foreground sm:block">{metric.caption}</p>
              </div>
            </div>
          ))}
        </section>

        <section className="overflow-hidden rounded-2xl border bg-card shadow-sm">
          <div className="border-b border-border/60 px-4 pt-4 sm:px-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold">Sales register</h2>
                <p className="mt-0.5 text-xs text-muted-foreground">Search, review and follow each sale from buyer to invoice.</p>
              </div>
              <div className="flex rounded-lg border bg-muted/30 p-1">
                <button type="button" onClick={() => { setActiveTab("sales"); setPage(1); }}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold ${activeTab === "sales" ? "bg-white text-primary shadow-sm" : "text-muted-foreground"}`}>
                  <ShoppingCart className="mr-1.5 inline h-3.5 w-3.5" />Sales
                </button>
                <button type="button" onClick={() => { setActiveTab("buyers"); setPage(1); }}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold ${activeTab === "buyers" ? "bg-white text-primary shadow-sm" : "text-muted-foreground"}`}>
                  <Users className="mr-1.5 inline h-3.5 w-3.5" />Buyers <span className="ml-1 opacity-70">{buyers.length}</span>
                </button>
              </div>
            </div>

            <div className="my-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(220px,1fr)_145px_155px_150px_150px_auto]">
              <div className="relative sm:col-span-2 lg:col-span-1">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input data-testid="input-search" value={search} onChange={event => { setSearch(event.target.value); setPage(1); }}
                  placeholder={activeTab === "sales" ? "Search buyer, phone, product or invoice" : "Search buyers and their sales"}
                  className="h-9 pl-9 text-xs" />
              </div>
              {activeTab === "sales" && (
                <>
                  <Select value={filterType} onValueChange={value => { setFilterType(value); setPage(1); }}>
                    <SelectTrigger className="h-9 text-xs"><SelectValue placeholder="Item type" /></SelectTrigger>
                    <SelectContent><SelectItem value="all">All item types</SelectItem><SelectItem value="Accessory">Accessories</SelectItem><SelectItem value="PPF">PPF rolls</SelectItem></SelectContent>
                  </Select>
                  <Select value={filterPayment} onValueChange={value => { setFilterPayment(value); setPage(1); }}>
                    <SelectTrigger className="h-9 text-xs"><SelectValue placeholder="Payment mode" /></SelectTrigger>
                    <SelectContent><SelectItem value="all">All payment modes</SelectItem>{PAYMENT_MODES.map(mode => <SelectItem key={mode} value={mode}>{mode}</SelectItem>)}</SelectContent>
                  </Select>
                  <label className="relative">
                    <CalendarDays className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                    <Input aria-label="From date" type="date" value={dateFrom} onChange={event => { setDateFrom(event.target.value); setPage(1); }} className="h-9 pl-8 text-xs" />
                  </label>
                  <label className="relative">
                    <CalendarDays className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                    <Input aria-label="To date" type="date" value={dateTo} onChange={event => { setDateTo(event.target.value); setPage(1); }} className="h-9 pl-8 text-xs" />
                  </label>
                </>
              )}
              {(search || filterType !== "all" || filterPayment !== "all" || dateFrom || dateTo) && (
                <Button variant="ghost" size="sm" className="h-9 text-xs text-muted-foreground" onClick={clearFilters}>
                  <X className="mr-1 h-3.5 w-3.5" />Clear
                </Button>
              )}
            </div>
            {dateFrom && dateTo && dateFrom > dateTo && <p className="mb-3 text-xs text-destructive">The start date must be before the end date.</p>}
          </div>

          {ordersError ? (
            <div className="p-12 text-center text-sm text-destructive">Sales could not be loaded. Please refresh and try again.</div>
          ) : activeTab === "sales" ? (
            <>
              <SalesTable
                orders={dateFrom && dateTo && dateFrom > dateTo ? [] : paginatedOrders}
                loading={ordersLoading}
                emptyText={orders.length === 0 ? "No resell sales yet. Record the first sale to start tracking buyers and stock." : "No sales match these filters. Try a different search or clear filters."}
                onInvoice={setInvoiceOrder} onEdit={setEditOrder} onDelete={setOrderToDelete}
              />
              {filteredOrders.length > PAGE_SIZE && (
                <div className="flex items-center justify-between border-t border-border/60 px-4 py-3 text-xs text-muted-foreground">
                  <span>Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, filteredOrders.length)} of {filteredOrders.length} sales</span>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(value => value - 1)}>Previous</Button>
                    <Button variant="outline" size="sm" disabled={page * PAGE_SIZE >= filteredOrders.length} onClick={() => setPage(value => value + 1)}>Next</Button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="divide-y divide-border/60">
              {filteredBuyers.length === 0 ? (
                <div className="p-12 text-center text-sm text-muted-foreground">No buyers match this search yet.</div>
              ) : filteredBuyers.map(buyer => (
                <div key={buyer.key} className={`grid gap-3 px-4 py-4 sm:grid-cols-[minmax(180px,1fr)_minmax(150px,1fr)_100px_140px_130px_auto] sm:items-center sm:px-5 ${activeBuyerKey === buyer.key ? "bg-primary/[0.035]" : "hover:bg-muted/20"}`}>
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary/10 text-xs font-bold text-primary">{buyer.name.trim().slice(0, 2).toUpperCase()}</span>
                    <span className="min-w-0"><span className="block truncate text-sm font-semibold">{buyer.name}</span><span className="block truncate text-[10px] text-muted-foreground">{buyer.gstin ? `GSTIN ${buyer.gstin}` : "GSTIN not recorded"}</span></span>
                  </div>
                  <span className="text-xs text-muted-foreground">{buyer.phone || "Phone not recorded"}</span>
                  <span className="text-xs"><b>{buyer.sales.length}</b> sale{buyer.sales.length === 1 ? "" : "s"}</span>
                  <span className="text-xs text-muted-foreground">Last sale {new Date(`${buyer.lastSale}T00:00:00`).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}</span>
                  <span className="text-sm font-bold">{formatCurrency(buyer.totalValue)}</span>
                  <Button variant={activeBuyerKey === buyer.key ? "secondary" : "outline"} size="sm" className="h-8 text-xs"
                    onClick={() => setActiveBuyerKey(activeBuyerKey === buyer.key ? null : buyer.key)}>
                    {activeBuyerKey === buyer.key ? "Hide history" : "View history"}
                  </Button>
                </div>
              ))}
              {activeBuyer && (
                <div className="space-y-4 bg-muted/15 p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-bold">{activeBuyer.name} · purchase history</h3>
                      <p className="mt-1 text-xs text-muted-foreground">{activeBuyer.phone || "No phone"} {activeBuyer.gstin ? `· GSTIN ${activeBuyer.gstin}` : ""} · {activeBuyer.sales.length} recorded sales · {formatCurrency(activeBuyer.totalValue)} total</p>
                    </div>
                    <Button size="sm" variant="outline" onClick={() => { setBuyerPrefill(activeBuyer); setIsCreateOpen(true); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
                      <Plus className="mr-1.5 h-3.5 w-3.5" />Record sale for buyer
                    </Button>
                  </div>
                  <SalesTable orders={buyerHistory} emptyText="No previous sales for this buyer." onInvoice={setInvoiceOrder} onEdit={setEditOrder} onDelete={setOrderToDelete} />
                </div>
              )}
            </div>
          )}
          <div className="flex items-center justify-between border-t border-border/60 px-4 py-3 text-[10px] text-muted-foreground">
            <span>{activeTab === "sales" ? `${filteredOrders.length} sales shown` : `${filteredBuyers.length} buyers found`}</span>
            <span className="inline-flex items-center gap-1.5"><ArrowUpRight className="h-3 w-3 text-emerald-600" />Inventory is updated when sales change</span>
          </div>
        </section>
      </div>

      <EditResellDialog key={editOrder?.id ?? "edit-closed"} order={editOrder} onClose={() => setEditOrder(null)} />
      <ResellInvoiceDialog order={invoiceOrder} onClose={() => setInvoiceOrder(null)} />
      <ConfirmActionDialog
        open={!!orderToDelete}
        onOpenChange={open => !open && setOrderToDelete(null)}
        title="Delete resell sale?"
        description="The sale record will be removed and its sold quantity returned to accessory or PPF inventory."
        onConfirm={() => {
          if (orderToDelete?.id) {
            deleteMutation.mutate(orderToDelete.id);
            setOrderToDelete(null);
          }
        }}
        isPending={deleteMutation.isPending}
      />
    </Layout>
  );
}
