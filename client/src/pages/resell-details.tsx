import { Layout } from "@/components/layout/layout";
import { ConfirmActionDialog } from "@/components/confirm-action-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { EditResellDialog, ResellPrintableInvoice } from "@/pages/resell";
import {
  buildResellBuyerProfiles,
  getResellBuyerKey,
  getResellOrderTotal,
  type ResellBuyerProfile,
} from "@/lib/resell-utils";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import type { AccessoryMaster, PPFMaster, ResellOrder } from "@shared/schema";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  ArrowLeft, ArrowUpRight, CalendarDays, Check, Eye, FileText, Layers,
  Package, Pencil, Phone, Printer, Search, Share2, ShoppingBag, Trash2, UserRound,
} from "lucide-react";
import { useMemo, useState } from "react";
import { useLocation, useRoute } from "wouter";

function formatCurrency(value: number) {
  return `₹${(Number(value) || 0).toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

function formatDate(value?: string) {
  if (!value) return "Date not recorded";
  const parsed = new Date(`${value}T00:00:00`);
  return Number.isNaN(parsed.getTime())
    ? value
    : parsed.toLocaleDateString("en-IN", { day: "2-digit", month: "long", year: "numeric" });
}

function decodeRoutePart(value?: string) {
  try {
    return decodeURIComponent(value || "");
  } catch {
    return value || "";
  }
}

function getSaleItem(order: ResellOrder) {
  if (order.itemType === "Accessory") {
    return {
      name: order.accessoryName || "Accessory",
      subtitle: order.accessoryCategory || "Accessory",
      quantity: `${order.quantity || 0} pcs`,
    };
  }
  return {
    name: order.ppfRollName || "PPF roll",
    subtitle: order.ppfBrandName || "PPF",
    quantity: `${order.sqft || 0} sqft`,
  };
}

function PageHeading({ title, description, onBack, action }: {
  title: string;
  description: string;
  onBack: () => void;
  action?: React.ReactNode;
}) {
  return (
    <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        <Button variant="outline" size="icon" className="mt-1 h-9 w-9 shrink-0" onClick={onBack} aria-label="Back to Resell">
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted-foreground">Resell <span className="px-1">/</span> Details</p>
          <h1 className="mt-1 truncate text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{description}</p>
        </div>
      </div>
      {action && <div className="flex flex-wrap gap-2 sm:justify-end">{action}</div>}
    </header>
  );
}

function DetailValue({ label, value, icon: Icon }: {
  label: string;
  value: React.ReactNode;
  icon?: typeof FileText;
}) {
  return (
    <div className="min-w-0 rounded-lg border bg-background p-4">
      <p className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
        {Icon && <Icon className="h-3.5 w-3.5" />}{label}
      </p>
      <div className="mt-2 break-words text-sm font-semibold">{value}</div>
    </div>
  );
}

export function ResellInventoryDetailsPage() {
  const [, params] = useRoute("/resell/inventory/:type");
  const [, setLocation] = useLocation();
  const [search, setSearch] = useState("");
  const inventoryType = params?.type;
  const showAccessories = inventoryType === "accessories";

  const { data: accessories = [], isLoading: accessoriesLoading, isError: accessoriesError } = useQuery<AccessoryMaster[]>({
    queryKey: ["/api/masters/accessories"],
  });
  const { data: ppfs = [], isLoading: ppfsLoading, isError: ppfsError } = useQuery<PPFMaster[]>({
    queryKey: ["/api/masters/ppf"],
  });

  const filteredAccessories = useMemo(() => {
    const query = search.trim().toLowerCase();
    return accessories.filter(item => !query || [item.name, item.category, item.hsnCode].join(" ").toLowerCase().includes(query))
      .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
  }, [accessories, search]);

  const filteredRolls = useMemo(() => {
    const query = search.trim().toLowerCase();
    return ppfs.flatMap(brand => (brand.rolls || []).map(roll => ({ brand, roll })))
      .filter(({ brand, roll }) => !query || [brand.name, roll.name, brand.hsnCode].join(" ").toLowerCase().includes(query))
      .sort((a, b) => a.brand.name.localeCompare(b.brand.name) || a.roll.name.localeCompare(b.roll.name));
  }, [ppfs, search]);

  if (!showAccessories && inventoryType !== "ppf") {
    return <Layout><div className="mx-auto max-w-5xl p-4 sm:p-8"><PageHeading title="Inventory not found" description="Choose an inventory type from the Resell page." onBack={() => setLocation("/resell")} /></div></Layout>;
  }

  const totalAccessoryUnits = accessories.reduce((sum, item) => sum + (item.quantity || 0), 0);
  const lowStockAccessories = accessories.filter(item => item.quantity > 0 && item.quantity <= Math.max(item.buffer || 0, 5)).length;
  const outOfStockAccessories = accessories.filter(item => item.quantity <= 0).length;
  const allRolls = ppfs.flatMap(brand => (brand.rolls || []).map(roll => ({ brand, roll })));
  const totalPpfStock = allRolls.reduce((sum, item) => sum + (item.roll.stock || 0), 0);
  const lowStockRolls = allRolls.filter(item => item.roll.stock > 0 && item.roll.stock <= 10).length;
  const outOfStockRolls = allRolls.filter(item => item.roll.stock <= 0).length;
  const isLoading = showAccessories ? accessoriesLoading : ppfsLoading;
  const isError = showAccessories ? accessoriesError : ppfsError;

  return (
    <Layout>
      <div className="mx-auto max-w-[1400px] space-y-6 p-4 sm:p-6 lg:p-8">
        <PageHeading
          title={showAccessories ? "Accessory inventory" : "PPF roll inventory"}
          description={showAccessories
            ? "Product, category, HSN and live stock levels."
            : "Brand and roll-level stock with remaining square footage."}
          onBack={() => setLocation("/resell")}
          action={
            <div className="flex gap-2">
              <Button variant={showAccessories ? "default" : "outline"} onClick={() => setLocation("/resell/inventory/accessories")}>Accessories</Button>
              <Button variant={!showAccessories ? "default" : "outline"} onClick={() => setLocation("/resell/inventory/ppf")}>PPF rolls</Button>
            </div>
          }
        />

        {isLoading ? (
          <div className="grid gap-3 sm:grid-cols-3">
            {[1, 2, 3].map(item => <div key={item} className="h-24 animate-pulse rounded-xl border bg-card" />)}
          </div>
        ) : isError ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
            Inventory details could not be loaded. Return to Resell and refresh the inventory data.
          </div>
        ) : (
          <>
            <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">
              {showAccessories ? [
                { label: "Products", value: accessories.length, icon: Package },
                { label: "Units in stock", value: totalAccessoryUnits.toLocaleString("en-IN"), icon: ShoppingBag },
                { label: "Low stock", value: lowStockAccessories, icon: Layers },
                { label: "Out of stock", value: outOfStockAccessories, icon: Trash2 },
              ].map(metric => (
                <Card key={metric.label}><CardContent className="flex items-center gap-3 p-4">
                  <span className="grid h-10 w-10 place-items-center rounded-lg bg-primary/10 text-primary"><metric.icon className="h-4 w-4" /></span>
                  <span><span className="block text-xl font-bold">{metric.value}</span><span className="text-xs text-muted-foreground">{metric.label}</span></span>
                </CardContent></Card>
              )) : [
                { label: "Brands", value: ppfs.length, icon: Layers },
                { label: "Rolls", value: allRolls.length, icon: Package },
                { label: "Remaining sqft", value: totalPpfStock.toLocaleString("en-IN", { maximumFractionDigits: 1 }), icon: ShoppingBag },
                { label: "Low / empty rolls", value: `${lowStockRolls} / ${outOfStockRolls}`, icon: Trash2 },
              ].map(metric => (
                <Card key={metric.label}><CardContent className="flex items-center gap-3 p-4">
                  <span className="grid h-10 w-10 place-items-center rounded-lg bg-violet-50 text-violet-700"><metric.icon className="h-4 w-4" /></span>
                  <span><span className="block text-xl font-bold">{metric.value}</span><span className="text-xs text-muted-foreground">{metric.label}</span></span>
                </CardContent></Card>
              ))}
            </section>

            <Card className="overflow-hidden">
              <CardHeader className="gap-4 border-b sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="text-lg">{showAccessories ? "Products and stock" : "PPF rolls and stock"}</CardTitle>
                  <p className="mt-1 text-xs text-muted-foreground">Stock shown here is the current live inventory used by Resell.</p>
                </div>
                <div className="relative w-full sm:max-w-sm">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input value={search} onChange={event => setSearch(event.target.value)}
                    placeholder={showAccessories ? "Search product, category or HSN" : "Search brand, roll or HSN"}
                    className="h-9 pl-9 text-sm" />
                </div>
              </CardHeader>
              {showAccessories ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[760px] text-left text-sm">
                    <thead className="bg-muted/40 text-xs text-muted-foreground"><tr>
                      <th className="px-5 py-3 font-semibold">Product</th><th className="px-5 py-3 font-semibold">Category</th>
                      <th className="px-5 py-3 font-semibold">HSN</th><th className="px-5 py-3 text-right font-semibold">Sale price</th>
                      <th className="px-5 py-3 text-right font-semibold">Purchase cost</th><th className="px-5 py-3 text-right font-semibold">On hand</th>
                    </tr></thead>
                    <tbody className="divide-y">
                      {filteredAccessories.map(item => (
                        <tr key={item.id || `${item.category}-${item.name}`} className="hover:bg-muted/20">
                          <td className="px-5 py-3.5 font-semibold">{item.name}</td>
                          <td className="px-5 py-3.5 text-muted-foreground">{item.category}</td>
                          <td className="px-5 py-3.5 font-mono text-xs text-muted-foreground">{item.hsnCode || "—"}</td>
                          <td className="px-5 py-3.5 text-right">{formatCurrency(item.price)}</td>
                          <td className="px-5 py-3.5 text-right text-muted-foreground">{item.lastPurchaseCost == null ? "—" : formatCurrency(item.lastPurchaseCost)}</td>
                          <td className="px-5 py-3.5 text-right">
                            <Badge variant={item.quantity <= 0 ? "destructive" : item.quantity <= Math.max(item.buffer || 0, 5) ? "secondary" : "outline"}>
                              {item.quantity} pcs
                            </Badge>
                          </td>
                        </tr>
                      ))}
                      {filteredAccessories.length === 0 && <tr><td colSpan={6} className="px-5 py-12 text-center text-sm text-muted-foreground">No accessory products match this search.</td></tr>}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[760px] text-left text-sm">
                    <thead className="bg-muted/40 text-xs text-muted-foreground"><tr>
                      <th className="px-5 py-3 font-semibold">Roll</th><th className="px-5 py-3 font-semibold">Brand</th>
                      <th className="px-5 py-3 font-semibold">HSN</th><th className="px-5 py-3 text-right font-semibold">Price / sqft</th>
                      <th className="px-5 py-3 text-right font-semibold">Remaining stock</th><th className="px-5 py-3 text-right font-semibold">Status</th>
                    </tr></thead>
                    <tbody className="divide-y">
                      {filteredRolls.map(({ brand, roll }) => (
                        <tr key={roll.id || `${brand.id}-${roll.name}`} className="hover:bg-muted/20">
                          <td className="px-5 py-3.5 font-semibold">{roll.name}</td>
                          <td className="px-5 py-3.5 text-muted-foreground">{brand.name}</td>
                          <td className="px-5 py-3.5 font-mono text-xs text-muted-foreground">{brand.hsnCode || "—"}</td>
                          <td className="px-5 py-3.5 text-right">{formatCurrency(brand.sellCost)}</td>
                          <td className="px-5 py-3.5 text-right font-semibold">{Number(roll.stock || 0).toLocaleString("en-IN", { maximumFractionDigits: 1 })} sqft</td>
                          <td className="px-5 py-3.5 text-right">
                            <Badge variant={roll.stock <= 0 ? "destructive" : roll.stock <= 10 ? "secondary" : "outline"}>
                              {roll.stock <= 0 ? "Out of stock" : roll.stock <= 10 ? "Low stock" : "Available"}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                      {filteredRolls.length === 0 && <tr><td colSpan={6} className="px-5 py-12 text-center text-sm text-muted-foreground">No PPF rolls match this search.</td></tr>}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </>
        )}
      </div>
    </Layout>
  );
}

export function ResellBuyerDetailsPage() {
  const [, params] = useRoute("/resell/buyers/:key");
  const [, setLocation] = useLocation();
  const buyerKey = decodeRoutePart(params?.key);
  const { data: orders = [], isLoading, isError } = useQuery<ResellOrder[]>({ queryKey: ["/api/resell"] });
  const buyer = useMemo(() => buildResellBuyerProfiles(orders).find(profile => profile.key === buyerKey), [orders, buyerKey]);

  const recordSale = () => {
    if (!buyer) return;
    const params = new URLSearchParams({ newSale: "1", buyer: buyer.key });
    setLocation(`/resell?${params.toString()}`);
  };

  if (isLoading) return <Layout><div className="mx-auto max-w-5xl p-8"><div className="h-48 animate-pulse rounded-xl border bg-card" /></div></Layout>;
  if (isError || !buyer) {
    return (
      <Layout><div className="mx-auto max-w-5xl space-y-5 p-4 sm:p-8">
        <PageHeading title="Buyer not found" description="This buyer may have no saved resale transactions." onBack={() => setLocation("/resell")} />
        {isError && <p className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">Buyer history could not be loaded. Refresh and try again.</p>}
      </div></Layout>
    );
  }

  const sales = [...buyer.sales].sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  const firstSale = sales[sales.length - 1];

  return (
    <Layout>
      <div className="mx-auto max-w-[1250px] space-y-6 p-4 sm:p-6 lg:p-8">
        <PageHeading
          title={buyer.name}
          description="Buyer profile, contact details and complete resale purchase history."
          onBack={() => setLocation("/resell")}
          action={<Button onClick={recordSale}><ShoppingBag className="mr-2 h-4 w-4" />Record sale for buyer</Button>}
        />

        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Card><CardContent className="flex items-center gap-3 p-4">
            <span className="grid h-10 w-10 place-items-center rounded-lg bg-primary/10 text-primary"><UserRound className="h-4 w-4" /></span>
            <span><span className="block text-xl font-bold">{sales.length}</span><span className="text-xs text-muted-foreground">Recorded sales</span></span>
          </CardContent></Card>
          <Card><CardContent className="flex items-center gap-3 p-4">
            <span className="grid h-10 w-10 place-items-center rounded-lg bg-emerald-50 text-emerald-700"><ShoppingBag className="h-4 w-4" /></span>
            <span><span className="block text-xl font-bold">{formatCurrency(buyer.totalValue)}</span><span className="text-xs text-muted-foreground">Lifetime sale value</span></span>
          </CardContent></Card>
          <Card><CardContent className="flex items-center gap-3 p-4">
            <span className="grid h-10 w-10 place-items-center rounded-lg bg-blue-50 text-blue-700"><CalendarDays className="h-4 w-4" /></span>
            <span><span className="block text-sm font-bold">{formatDate(buyer.lastSale)}</span><span className="text-xs text-muted-foreground">Most recent purchase</span></span>
          </CardContent></Card>
          <Card><CardContent className="flex items-center gap-3 p-4">
            <span className="grid h-10 w-10 place-items-center rounded-lg bg-violet-50 text-violet-700"><CalendarDays className="h-4 w-4" /></span>
            <span><span className="block text-sm font-bold">{formatDate(firstSale?.date)}</span><span className="text-xs text-muted-foreground">First recorded purchase</span></span>
          </CardContent></Card>
        </section>

        <Card>
          <CardHeader><CardTitle className="text-lg">Buyer information</CardTitle></CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <DetailValue label="Buyer / store" value={buyer.name} icon={UserRound} />
            <DetailValue label="Phone number" value={buyer.phone || "Not recorded"} icon={Phone} />
            <DetailValue label="GSTIN" value={buyer.gstin || "Not recorded"} icon={FileText} />
          </CardContent>
        </Card>

        <Card className="overflow-hidden">
          <CardHeader className="border-b">
            <CardTitle className="text-lg">Purchase history</CardTitle>
            <p className="text-xs text-muted-foreground">Select a sale to open its full detail and invoice page.</p>
          </CardHeader>
          <div className="divide-y">
            {sales.map(order => {
              const item = getSaleItem(order);
              return (
                <div key={order.id} className="flex flex-col gap-3 p-4 transition-colors hover:bg-muted/20 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className={`mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-lg ${order.itemType === "PPF" ? "bg-violet-50 text-violet-700" : "bg-blue-50 text-blue-700"}`}>
                      {order.itemType === "PPF" ? <Layers className="h-4 w-4" /> : <Package className="h-4 w-4" />}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{item.name}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">{item.subtitle} · {item.quantity}</p>
                      <p className="mt-1 text-xs text-muted-foreground">{formatDate(order.date)} · {order.invoiceNo || "No invoice number"}</p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-4 sm:justify-end">
                    <div className="text-left sm:text-right">
                      <p className="text-sm font-bold">{formatCurrency(getResellOrderTotal(order))}</p>
                      <p className="text-xs text-muted-foreground">{order.paymentMode || "Cash"}</p>
                    </div>
                    <Button variant="outline" size="sm" onClick={() => order.id && setLocation(`/resell/sales/${encodeURIComponent(order.id)}`)}>
                      <Eye className="mr-1.5 h-3.5 w-3.5" />Open sale
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      </div>
    </Layout>
  );
}

export function ResellSaleDetailsPage() {
  const [, params] = useRoute("/resell/sales/:id");
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const id = decodeRoutePart(params?.id);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const { data: orders = [], isLoading, isError } = useQuery<ResellOrder[]>({ queryKey: ["/api/resell"] });
  const {
    data: accessories = [],
    isLoading: accessoriesLoading,
    isError: accessoriesError,
  } = useQuery<AccessoryMaster[]>({ queryKey: ["/api/masters/accessories"] });
  const {
    data: ppfs = [],
    isLoading: ppfsLoading,
    isError: ppfsError,
  } = useQuery<PPFMaster[]>({ queryKey: ["/api/masters/ppf"] });
  const order = orders.find(item => item.id === id);

  const deleteMutation = useMutation({
    mutationFn: () => apiRequest("DELETE", `/api/resell/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/resell"] });
      queryClient.invalidateQueries({ queryKey: ["/api/masters/accessories"] });
      queryClient.invalidateQueries({ queryKey: ["/api/masters/ppf"] });
      toast({ title: "Sale deleted and inventory returned" });
      setLocation("/resell");
    },
    onError: (error: any) => toast({ title: error?.message || "Failed to delete sale", variant: "destructive" }),
  });

  if (isLoading) return <Layout><div className="mx-auto max-w-5xl p-8"><div className="h-48 animate-pulse rounded-xl border bg-card" /></div></Layout>;
  if (isError || !order) {
    return (
      <Layout><div className="mx-auto max-w-5xl space-y-5 p-4 sm:p-8">
        <PageHeading title="Sale not found" description="This resale transaction may have been removed or is unavailable." onBack={() => setLocation("/resell")} />
        {isError && <p className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">Sale details could not be loaded. Refresh and try again.</p>}
      </div></Layout>
    );
  }

  const item = getSaleItem(order);
  const total = getResellOrderTotal(order);
  const gstAmount = Math.max(0, total - order.totalAmount);
  const inventoryLoading = order.itemType === "Accessory" ? accessoriesLoading : ppfsLoading;
  const inventoryError = order.itemType === "Accessory" ? accessoriesError : ppfsError;
  const currentStock = order.itemType === "Accessory"
    ? accessories.find(item => item.id === order.accessoryId)?.quantity
    : ppfs.flatMap(brand => brand.rolls || []).find(roll => roll.id === order.ppfRollId)?.stock;
  const currentStockLabel = inventoryLoading
    ? "Loading current stock…"
    : inventoryError
      ? "Current stock unavailable"
      : currentStock !== undefined
        ? `${currentStock} ${order.itemType === "PPF" ? "sqft" : "pcs"}`
        : "Item no longer in current inventory";
  const buyerKey = getResellBuyerKey(order);
  const whatsappPhone = (order.buyerPhone || "").replace(/\D/g, "");
  const whatsappNumber = whatsappPhone.startsWith("91") ? whatsappPhone : `91${whatsappPhone.replace(/^0/, "")}`;
  const whatsappText = encodeURIComponent(`Hello ${order.buyerName}, your resale invoice ${order.invoiceNo || ""} totals ${formatCurrency(total)}. Thank you.`);

  return (
    <Layout>
      <style>{`@media print { @page { size: A4; margin: 10mm; } body * { visibility: hidden !important; } #resell-printable-invoice, #resell-printable-invoice * { visibility: visible !important; } #resell-printable-invoice { position: absolute; left: 0; top: 0; width: 100%; } }`}</style>
      <div className="mx-auto max-w-[1250px] space-y-6 p-4 sm:p-6 lg:p-8">
        <PageHeading
          title={order.invoiceNo ? `Sale ${order.invoiceNo}` : "Resell sale details"}
          description={`${order.itemType} sale recorded ${formatDate(order.date)}.`}
          onBack={() => setLocation("/resell")}
          action={
            <>
              <Button variant="outline" onClick={() => window.print()}><Printer className="mr-2 h-4 w-4" />Print / Save PDF</Button>
              {whatsappPhone && <Button variant="outline" onClick={() => window.open(`https://web.whatsapp.com/send?phone=${whatsappNumber}&text=${whatsappText}`, "_blank", "noopener,noreferrer")}><Share2 className="mr-2 h-4 w-4" />WhatsApp</Button>}
              <Button variant="outline" onClick={() => setEditOpen(true)}><Pencil className="mr-2 h-4 w-4" />Edit sale</Button>
              <Button variant="outline" className="text-destructive hover:text-destructive" onClick={() => setDeleteOpen(true)}><Trash2 className="mr-2 h-4 w-4" />Delete</Button>
            </>
          }
        />

        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <DetailValue label="Invoice number" value={order.invoiceNo || "Not generated"} icon={FileText} />
          <DetailValue label="Sale date" value={formatDate(order.date)} icon={CalendarDays} />
          <DetailValue label="Payment mode" value={order.paymentMode || "Cash"} icon={Check} />
          <DetailValue label="Grand total" value={<span className="text-lg text-primary">{formatCurrency(total)}</span>} icon={ShoppingBag} />
        </section>

        <section className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(320px,.85fr)]">
          <Card>
            <CardHeader><CardTitle className="text-lg">Item sold</CardTitle></CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2">
              <DetailValue label={order.itemType === "PPF" ? "Roll" : "Product"} value={item.name} icon={order.itemType === "PPF" ? Layers : Package} />
              <DetailValue label={order.itemType === "PPF" ? "Brand" : "Category"} value={item.subtitle} />
              <DetailValue label="Quantity sold" value={item.quantity} />
              <DetailValue label="Current stock" value={currentStockLabel} />
              <DetailValue label="Unit price" value={formatCurrency(order.unitPrice)} />
              <DetailValue label="HSN code" value={order.hsnCode || "Not recorded"} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle className="text-lg">Buyer</CardTitle>
              <Button variant="ghost" size="sm" onClick={() => setLocation(`/resell/buyers/${encodeURIComponent(buyerKey)}`)}>
                View profile <ArrowUpRight className="ml-1.5 h-3.5 w-3.5" />
              </Button>
            </CardHeader>
            <CardContent className="grid gap-3">
              <DetailValue label="Buyer / store" value={order.buyerName} icon={UserRound} />
              <DetailValue label="Phone number" value={order.buyerPhone || "Not recorded"} icon={Phone} />
              <DetailValue label="GSTIN" value={order.buyerGstin || "Not recorded"} icon={FileText} />
            </CardContent>
          </Card>
        </section>

        <section className="grid gap-5 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle className="text-lg">Amount breakdown</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="flex justify-between gap-3 text-sm"><span className="text-muted-foreground">Items subtotal</span><span className="font-medium">{formatCurrency(order.totalAmount)}</span></div>
              <div className="flex justify-between gap-3 text-sm"><span className="text-muted-foreground">{order.gstType && order.gstType !== "None" ? `${order.gstType} GST · ${order.gstPercentage || 0}%` : "GST"}</span><span className="font-medium">{gstAmount > 0 ? formatCurrency(gstAmount) : "No GST"}</span></div>
              <div className="flex justify-between gap-3 border-t pt-3 text-base font-bold"><span>Invoice total</span><span className="text-primary">{formatCurrency(total)}</span></div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="text-lg">Sale notes</CardTitle></CardHeader>
            <CardContent>
              <p className="whitespace-pre-wrap text-sm text-muted-foreground">{order.notes?.trim() || "No notes were added to this sale."}</p>
            </CardContent>
          </Card>
        </section>

        <Card className="overflow-hidden">
          <CardHeader className="border-b">
            <CardTitle className="flex items-center gap-2 text-lg"><FileText className="h-4 w-4 text-primary" />Invoice preview</CardTitle>
            <p className="text-xs text-muted-foreground">This invoice is printed or saved as a PDF from the button above.</p>
          </CardHeader>
          <CardContent className="overflow-x-auto p-2 sm:p-5">
            <ResellPrintableInvoice order={order} />
          </CardContent>
        </Card>
      </div>

      <EditResellDialog order={editOpen ? order : null} onClose={() => setEditOpen(false)} />
      <ConfirmActionDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete resell sale?"
        description="This removes the sale record and returns its sold quantity to accessory or PPF inventory."
        onConfirm={() => deleteMutation.mutate()}
        isPending={deleteMutation.isPending}
      />
    </Layout>
  );
}
