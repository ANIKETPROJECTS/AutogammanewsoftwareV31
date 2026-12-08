import { Layout } from "@/components/layout/layout";
import { PAYMENT_METHODS } from "@shared/payment-methods";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { HsnCombobox } from "@/components/ui/hsn-combobox";
import { ConfirmActionDialog } from "@/components/confirm-action-dialog";
import {
  ShoppingCart, Plus, Search, Package, Layers, ChevronLeft, ChevronRight,
  Trash2, X, AlertTriangle, IndianRupee, Pencil, FileText, Printer, Download,
  Users, CalendarDays, ReceiptText, ArrowUpRight
} from "lucide-react";
import { useState, useMemo, useRef, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { ResellOrder, AccessoryMaster, PPFMaster } from "@shared/schema";
import type { ResellBuyerProfile } from "@/lib/resell-utils";
export type { ResellBuyerProfile } from "@/lib/resell-utils";
import autoGammaLogo from "@assets/logoAutogamma_1770051027228.png";
import html2canvas from "html2canvas";

const PAYMENT_MODES = [...PAYMENT_METHODS, "Cheque", "Credit"];
const GST_RATES = [0, 5, 12, 18, 28];
const PAGE_SIZE = 10;

const BUSINESS_INFO = {
  name: "Auto Gamma",
  address: "Shop no. 09 & 10, Shreeji Parasio, Prasad Hotel Road, near Panvel Highway, beside Tulsi Aangan Soc, Katrap, Badlapur, Maharashtra 421503",
  phone: "+91 77380 16768",
  email: "support@autogamma.in",
  website: "www.autogamma.in",
  gst: "27ACEFA1874A1ZS",
};

function formatCurrency(n: number) {
  return "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 0 });
}

function formatCurrencyFull(n: number) {
  return "₹" + n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function Pagination({ page, total, pageSize, onChange }: {
  page: number; total: number; pageSize: number; onChange: (p: number) => void;
}) {
  const totalPages = Math.ceil(total / pageSize);
  if (totalPages <= 1) return null;
  return (
    <div className="flex items-center justify-between px-4 py-3 border-t border-border/40 bg-muted/20">
      <p className="text-xs text-muted-foreground">
        Showing {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)} of {total}
      </p>
      <div className="flex items-center gap-1">
        <Button variant="outline" size="sm" className="h-7 w-7 p-0" disabled={page === 1} onClick={() => onChange(page - 1)}>
          <ChevronLeft className="h-3.5 w-3.5" />
        </Button>
        {Array.from({ length: totalPages }, (_, i) => i + 1)
          .filter(p => p === 1 || p === totalPages || Math.abs(p - page) <= 1)
          .reduce<(number | "...")[]>((acc, p, idx, arr) => {
            if (idx > 0 && p - (arr[idx - 1] as number) > 1) acc.push("...");
            acc.push(p);
            return acc;
          }, [])
          .map((p, i) =>
            p === "..." ? (
              <span key={`e${i}`} className="text-xs text-muted-foreground px-1">…</span>
            ) : (
              <Button key={p} variant={page === p ? "default" : "outline"} size="sm"
                className={`h-7 w-7 p-0 text-xs ${page === p ? "bg-primary text-white" : ""}`}
                onClick={() => onChange(p as number)}>
                {p}
              </Button>
            )
          )}
        <Button variant="outline" size="sm" className="h-7 w-7 p-0" disabled={page === totalPages} onClick={() => onChange(page + 1)}>
          <ChevronRight className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}

// ── INVENTORY OVERVIEW ───────────────────────────────────────────────────────
export function InventoryOverview({ accessories, ppfs }: { accessories: AccessoryMaster[]; ppfs: PPFMaster[] }) {
  const [, setLocation] = useLocation();

  const totalAccQty = accessories.reduce((s, a) => s + (a.quantity ?? 0), 0);
  const lowStockAcc = accessories.filter(a => (a.quantity ?? 0) > 0 && (a.quantity ?? 0) <= 5);
  const outOfStockAcc = accessories.filter(a => (a.quantity ?? 0) === 0);

  const totalPPFRolls = ppfs.reduce((s, p) => s + (p.rolls?.length ?? 0), 0);
  const totalPPFSqft = ppfs.reduce((s, p) => s + (p.rolls ?? []).reduce((rs, r) => rs + (r.stock ?? 0), 0), 0);
  const activeRolls = ppfs.flatMap(p => (p.rolls ?? []).filter(r => r.stock > 10));
  const depletedRolls = ppfs.flatMap(p => (p.rolls ?? []).filter(r => r.stock <= 10));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <div className="rounded-xl border border-border/60 bg-background shadow-sm overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border/40 bg-muted/20">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-100 flex items-center justify-center">
              <Package className="h-4 w-4 text-blue-600" />
            </div>
            <div>
              <p className="font-semibold text-sm text-foreground">Accessories Inventory</p>
              <p className="text-xs text-muted-foreground">{accessories.length} products across all categories</p>
            </div>
          </div>
          <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => setLocation("/resell/inventory/accessories")}>
            View inventory <ArrowUpRight className="ml-1.5 h-3.5 w-3.5" />
          </Button>
        </div>
        <div className="px-5 py-4">
          <div className="grid grid-cols-3 gap-4 mb-3">
            <div className="text-center p-2.5 rounded-lg bg-muted/30">
              <p className="text-xl font-bold text-foreground">{accessories.length}</p>
              <p className="text-[10px] text-muted-foreground uppercase tracking-wide">Products</p>
            </div>
            <div className="text-center p-2.5 rounded-lg bg-muted/30">
              <p className="text-xl font-bold text-foreground">{totalAccQty}</p>
              <p className="text-[10px] text-muted-foreground uppercase tracking-wide">Total Qty</p>
            </div>
            <div className="text-center p-2.5 rounded-lg bg-muted/30">
              <p className="text-xl font-bold text-amber-600">{lowStockAcc.length}</p>
              <p className="text-[10px] text-muted-foreground uppercase tracking-wide">Low Stock</p>
            </div>
          </div>
          {outOfStockAcc.length > 0 && (
            <div className="flex items-center gap-1.5 text-xs text-red-600 bg-red-50 rounded-lg px-3 py-1.5 mb-2">
              <AlertTriangle className="h-3.5 w-3.5 flex-shrink-0" />
              {outOfStockAcc.length} item{outOfStockAcc.length !== 1 ? "s" : ""} out of stock
            </div>
          )}
          <p className="mt-3 text-xs text-muted-foreground">Open the full inventory page to search products, review pricing and inspect stock levels.</p>
        </div>
      </div>

      <div className="rounded-xl border border-border/60 bg-background shadow-sm overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border/40 bg-muted/20">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-purple-100 flex items-center justify-center">
              <Layers className="h-4 w-4 text-purple-600" />
            </div>
            <div>
              <p className="font-semibold text-sm text-foreground">PPF Rolls Inventory</p>
              <p className="text-xs text-muted-foreground">{ppfs.length} brands · {totalPPFRolls} rolls</p>
            </div>
          </div>
          <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => setLocation("/resell/inventory/ppf")}>
            View inventory <ArrowUpRight className="ml-1.5 h-3.5 w-3.5" />
          </Button>
        </div>
        <div className="px-5 py-4">
          <div className="grid grid-cols-3 gap-4 mb-3">
            <div className="text-center p-2.5 rounded-lg bg-muted/30">
              <p className="text-xl font-bold text-foreground">{ppfs.length}</p>
              <p className="text-[10px] text-muted-foreground uppercase tracking-wide">Brands</p>
            </div>
            <div className="text-center p-2.5 rounded-lg bg-muted/30">
              <p className="text-xl font-bold text-foreground">{activeRolls.length}</p>
              <p className="text-[10px] text-muted-foreground uppercase tracking-wide">Active Rolls</p>
            </div>
            <div className="text-center p-2.5 rounded-lg bg-muted/30">
              <p className="text-xl font-bold text-purple-600">{totalPPFSqft.toFixed(0)}</p>
              <p className="text-[10px] text-muted-foreground uppercase tracking-wide">Total sqft</p>
            </div>
          </div>
          {depletedRolls.length > 0 && (
            <div className="flex items-center gap-1.5 text-xs text-amber-700 bg-amber-50 rounded-lg px-3 py-1.5 mb-2">
              <AlertTriangle className="h-3.5 w-3.5 flex-shrink-0" />
              {depletedRolls.length} roll{depletedRolls.length !== 1 ? "s" : ""} ≤10 sqft remaining
            </div>
          )}
          <p className="mt-3 text-xs text-muted-foreground">Open the full roll register to review each roll, brand and remaining square footage.</p>
        </div>
      </div>
    </div>
  );
}

// ── GST SECTION COMPONENT ─────────────────────────────────────────────────────
function GstSection({
  gstType, setGstType,
  gstPct, setGstPct,
  hsnCode, setHsnCode,
  baseAmount,
  showPreview = true,
  compact = false,
}: {
  gstType: "None" | "Internal" | "External";
  setGstType: (v: "None" | "Internal" | "External") => void;
  gstPct: string;
  setGstPct: (v: string) => void;
  hsnCode: string;
  setHsnCode: (v: string) => void;
  baseAmount: number;
  showPreview?: boolean;
  compact?: boolean;
}) {
  const gst = parseFloat(gstPct) || 0;
  const half = gst / 2;
  const gstAmt = Math.round(baseAmount * gst / 100);
  const halfAmt = Math.round(baseAmount * half / 100);
  const grandTotal = baseAmount + gstAmt;

  return (
    <div className={compact ? "space-y-4" : "space-y-4 border border-border/40 rounded-lg p-4 bg-muted/10"}>
      <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">GST & Invoice</p>

      {/* GST Type */}
      <div className="space-y-1.5">
        <Label className="text-sm">GST Type</Label>
        <div className="grid grid-cols-3 gap-2">
          {(["None", "Internal", "External"] as const).map(t => (
            <button key={t} type="button"
              data-testid={`button-gst-type-${t.toLowerCase()}`}
              onClick={() => setGstType(t)}
              className={`rounded-lg border px-2 py-2 text-xs font-medium transition-all
                ${gstType === t ? "border-primary bg-primary/5 text-primary" : "border-border text-muted-foreground hover:border-primary/40"}`}>
              {t === "None" ? "No GST" : t === "Internal" ? "Internal" : "External"}
            </button>
          ))}
        </div>
      </div>

      {/* Single GST % input for Internal and External */}
      {gstType !== "None" && (
        <div className="space-y-1.5">
          <Label className="text-sm">
            GST %
            {gstType === "Internal" && gst > 0 && (
              <span className="text-muted-foreground font-normal ml-1.5">
                → CGST {half}% + SGST {half}%
              </span>
            )}
          </Label>
          <Input
            data-testid="input-gst-pct"
            type="number" min="0" max="100" step="0.01"
            placeholder={gstType === "Internal" ? "e.g. 18 (splits to 9+9)" : "e.g. 18"}
            value={gstPct}
            onChange={e => setGstPct(e.target.value)}
          />
        </div>
      )}

      {/* HSN Code */}
      <div className="space-y-1.5">
        <Label className="text-sm">HSN Code <span className="text-muted-foreground font-normal">(optional)</span></Label>
        <HsnCombobox value={hsnCode} onChange={setHsnCode} placeholder="Search or type HSN code..." />
      </div>

      {/* Live Calculation Preview */}
      {showPreview && gstType !== "None" && gst > 0 && baseAmount > 0 && (
        <div className="rounded-lg bg-slate-50 border border-slate-200 px-4 py-3 space-y-1.5">
          <div className="flex justify-between text-sm text-slate-600">
            <span className="font-medium">Total Amount</span>
            <span className="font-bold text-slate-900">{formatCurrency(baseAmount)}</span>
          </div>
          {gstType === "Internal" ? (
            <>
              <div className="flex justify-between text-xs text-slate-500">
                <span>CGST {half}%</span>
                <span>+ {formatCurrency(halfAmt)}</span>
              </div>
              <div className="flex justify-between text-xs text-slate-500">
                <span>SGST {half}%</span>
                <span>+ {formatCurrency(halfAmt)}</span>
              </div>
            </>
          ) : (
            <div className="flex justify-between text-xs text-slate-500">
              <span>IGST {gst}%</span>
              <span>+ {formatCurrency(gstAmt)}</span>
            </div>
          )}
          <div className="flex justify-between font-bold text-sm border-t border-slate-300 pt-1.5">
            <span>Grand Total</span>
            <span className="text-primary">{formatCurrency(grandTotal)}</span>
          </div>
        </div>
      )}
    </div>
  );
}

// ── CREATE RESELL DIALOG ──────────────────────────────────────────────────────
export function CreateResellForm({ open, onClose, accessories, ppfs, buyers, prefillBuyer, variant = "standard" }: {
  open: boolean; onClose: () => void;
  accessories: AccessoryMaster[]; ppfs: PPFMaster[];
  buyers: ResellBuyerProfile[];
  prefillBuyer?: ResellBuyerProfile | null;
  variant?: "standard" | "jobCard";
}) {
  const { toast } = useToast();
  const [itemType, setItemType] = useState<"Accessory" | "PPF">("Accessory");
  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
  const [buyerName, setBuyerName] = useState("");
  const [buyerPhone, setBuyerPhone] = useState("");
  const [buyerGstin, setBuyerGstin] = useState("");
  const [buyerMenuOpen, setBuyerMenuOpen] = useState(false);

  const [selectedAccessoryId, setSelectedAccessoryId] = useState("");
  const [quantity, setQuantity] = useState("");

  const [selectedBrandId, setSelectedBrandId] = useState("");
  const [selectedRollId, setSelectedRollId] = useState("");
  const [sqft, setSqft] = useState("");

  const [unitPrice, setUnitPrice] = useState("");
  const [totalAmount, setTotalAmount] = useState(""); // PPF only (manual)
  const [paymentMode, setPaymentMode] = useState("Cash");
  const [notes, setNotes] = useState("");

  const [gstType, setGstType] = useState<"None" | "Internal" | "External">("None");
  const [gstPct, setGstPct] = useState("");
  const [hsnCode, setHsnCode] = useState("");

  const selectedAccessory = accessories.find(a => a.id === selectedAccessoryId);
  const selectedBrand = ppfs.find(p => p.id === selectedBrandId);
  const selectedRoll = selectedRollId ? selectedBrand?.rolls?.find(r => r.id === selectedRollId) : undefined;
  const matchingBuyers = buyers
    .filter(buyer => {
      const query = buyerName.trim().toLowerCase();
      if (!query) return true;
      const digitQuery = query.replace(/\D/g, "");
      return buyer.name.toLowerCase().includes(query)
        || (digitQuery.length >= 3 && buyer.phone.replace(/\D/g, "").includes(digitQuery))
        || buyer.gstin.toLowerCase().includes(query);
    })
    .slice(0, 5);

  useEffect(() => {
    if (!open || !prefillBuyer) return;
    setBuyerName(prefillBuyer.name);
    setBuyerPhone(prefillBuyer.phone);
    setBuyerGstin(prefillBuyer.gstin);
  }, [open, prefillBuyer?.key]);

  const qty = parseFloat(quantity) || 0;
  const sqftVal = parseFloat(sqft) || 0;
  const unitPriceVal = parseFloat(unitPrice) || 0;
  const totalAmountVal = parseFloat(totalAmount) || 0;

  // Standard Resell keeps per-unit accessory pricing; Job Card resale accepts one total for the selected quantity.
  const baseAmount = itemType === "Accessory" && variant !== "jobCard"
    ? qty * unitPriceVal
    : totalAmountVal;

  const gst = parseFloat(gstPct) || 0;
  const half = gst / 2;
  const gstAmount = gstType !== "None" ? Math.round(baseAmount * gst / 100) : 0;
  const grandTotal = baseAmount + gstAmount;

  const handleAccessorySelect = (id: string) => {
    setSelectedAccessoryId(id);
    const acc = accessories.find(a => a.id === id);
    if (acc) setUnitPrice(acc.price.toString());
    setTotalAmount("");
  };

  const handleBrandSelect = (v: string) => {
    setSelectedBrandId(v);
    setSelectedRollId("");
    setSqft("");
    const brand = ppfs.find(item => item.id === v);
    setUnitPrice(Number(brand?.sellCost || 0).toString());
    setTotalAmount("");
  };

  const mutation = useMutation({
    mutationFn: (data: any) => apiRequest("POST", "/api/resell", data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/resell"] });
      queryClient.invalidateQueries({ queryKey: ["/api/masters/accessories"] });
      queryClient.invalidateQueries({ queryKey: ["/api/masters/ppf"] });
      toast({ title: "Resell entry created successfully" });
      onClose();
      resetForm();
    },
    onError: (err: any) => {
      toast({ title: err?.message || "Failed to create resell entry", variant: "destructive" });
    },
  });

  const resetForm = () => {
    setItemType("Accessory"); setDate(new Date().toISOString().split("T")[0]);
    setBuyerName(""); setBuyerPhone(""); setBuyerGstin("");
    setBuyerMenuOpen(false);
    setSelectedAccessoryId(""); setQuantity("");
    setSelectedBrandId(""); setSelectedRollId(""); setSqft("");
    setUnitPrice(""); setTotalAmount(""); setPaymentMode("Cash"); setNotes("");
    setGstType("None"); setGstPct(""); setHsnCode("");
  };

  const handleSubmit = () => {
    if (!buyerName.trim()) { toast({ title: "Buyer name is required", variant: "destructive" }); return; }
    if (!date) { toast({ title: "Date is required", variant: "destructive" }); return; }

    const gstPayload = {
      gstType,
      gstPercentage: gstType !== "None" ? gst : 0,
      cgstPercentage: gstType === "Internal" ? half : 0,
      sgstPercentage: gstType === "Internal" ? half : 0,
      igstPercentage: gstType === "External" ? gst : 0,
      gstAmount,
      grandTotal,
      hsnCode,
    };

    if (itemType === "Accessory") {
      if (!selectedAccessoryId) { toast({ title: "Please select an accessory", variant: "destructive" }); return; }
      if (!qty || qty <= 0) { toast({ title: "Quantity must be greater than 0", variant: "destructive" }); return; }
      if (!Number.isInteger(qty)) { toast({ title: "Quantity must be a whole number", variant: "destructive" }); return; }
      if (selectedAccessory && qty > selectedAccessory.quantity) {
        toast({ title: `Insufficient stock. Available: ${selectedAccessory.quantity} pcs`, variant: "destructive" }); return;
      }
      if (baseAmount <= 0) {
        toast({
          title: variant === "jobCard" ? "Customer total must be greater than 0" : "Unit price must be greater than 0",
          variant: "destructive",
        });
        return;
      }
      mutation.mutate({
        date, buyerName, buyerPhone, buyerGstin, paymentMode, notes,
        ...gstPayload, itemType,
        accessoryId: selectedAccessoryId,
        accessoryName: selectedAccessory?.name ?? "",
        accessoryCategory: selectedAccessory?.category ?? "",
        quantity: qty,
        unitPrice: variant === "jobCard" ? baseAmount / qty : unitPriceVal,
        totalAmount: baseAmount,
      });
    } else {
      if (!selectedBrandId) { toast({ title: "Please select a PPF brand", variant: "destructive" }); return; }
      if (!selectedRollId) { toast({ title: "Please select a PPF roll", variant: "destructive" }); return; }
      if (!sqftVal || sqftVal <= 0) { toast({ title: "Sqft must be greater than 0", variant: "destructive" }); return; }
      if (selectedRoll && sqftVal > selectedRoll.stock) {
        toast({ title: `Insufficient stock. Available: ${selectedRoll.stock} sqft`, variant: "destructive" }); return;
      }
      if (!totalAmountVal || totalAmountVal <= 0) { toast({ title: "Total amount must be greater than 0", variant: "destructive" }); return; }
      mutation.mutate({
        date, buyerName, buyerPhone, buyerGstin, paymentMode, notes,
        ...gstPayload, itemType,
        ppfBrandId: selectedBrandId,
        ppfBrandName: selectedBrand?.name ?? "",
        ppfRollId: selectedRollId,
        ppfRollName: selectedRoll?.name ?? "",
        sqft: sqftVal,
        unitPrice: sqftVal > 0 ? totalAmountVal / sqftVal : unitPriceVal,
        totalAmount: totalAmountVal,
      });
    }
  };

  const selectBuyer = (buyer: ResellBuyerProfile) => {
    setBuyerName(buyer.name);
    setBuyerPhone(buyer.phone);
    setBuyerGstin(buyer.gstin);
    setBuyerMenuOpen(false);
  };

  if (!open) return null;

  if (variant === "jobCard") {
    return (
      <div className="space-y-4 sm:space-y-6" data-testid="resell-job-card-form">
        <Card className="border-slate-200">
          <CardHeader className="border-b bg-slate-50/50 px-4 py-3 sm:px-6 sm:py-4">
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5 text-red-600" />
              <CardTitle className="text-lg font-bold">Reseller Customer Information</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-4 p-4 sm:p-6">
            <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6">
              <div className="space-y-1.5">
                <Label className="text-sm font-semibold text-slate-700">Reseller Phone</Label>
                <Input
                  data-testid="input-buyer-phone"
                  placeholder="10-digit number"
                  maxLength={10}
                  value={buyerPhone}
                  onChange={event => setBuyerPhone(event.target.value.replace(/\D/g, ""))}
                  className="h-11"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-sm font-semibold text-slate-700">Reseller Name / Company *</Label>
                <div className="relative">
                  <Input
                    data-testid="input-buyer-name"
                    placeholder="Search existing reseller or enter a new company"
                    autoComplete="off"
                    value={buyerName}
                    onFocus={() => setBuyerMenuOpen(true)}
                    onBlur={() => setBuyerMenuOpen(false)}
                    onChange={event => {
                      setBuyerName(event.target.value);
                      setBuyerMenuOpen(true);
                    }}
                    className="h-11"
                  />
                  {buyerMenuOpen && matchingBuyers.length > 0 && (
                    <div className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-lg border bg-white p-1 shadow-lg">
                      {matchingBuyers.map(buyer => (
                        <button
                          key={buyer.key}
                          type="button"
                          onMouseDown={event => event.preventDefault()}
                          onClick={() => selectBuyer(buyer)}
                          className="flex w-full items-center justify-between rounded-md px-3 py-2 text-left hover:bg-muted/60"
                        >
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-medium">{buyer.name}</span>
                            <span className="block text-xs text-muted-foreground">
                              {buyer.phone || "No phone recorded"} · {buyer.sales.length} sale{buyer.sales.length === 1 ? "" : "s"}
                            </span>
                          </span>
                          <span className="ml-3 whitespace-nowrap text-xs font-semibold text-emerald-700">
                            {formatCurrency(buyer.totalValue)}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                {buyerName.trim() && !matchingBuyers.some(buyer => buyer.name.toLowerCase() === buyerName.trim().toLowerCase()) && (
                  <p className="text-xs text-muted-foreground">New reseller — these details will be available to reuse after saving.</p>
                )}
              </div>
            </div>
            <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-sm font-semibold text-slate-700">Reseller GSTIN</Label>
                <Input
                  data-testid="input-buyer-gstin"
                  placeholder="GSTIN (optional)"
                  maxLength={15}
                  value={buyerGstin}
                  onChange={event => setBuyerGstin(event.target.value.toUpperCase())}
                  className="h-11"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-sm font-semibold text-slate-700">Sale Date *</Label>
                <Input data-testid="input-date" type="date" value={date} onChange={event => setDate(event.target.value)} className="h-11" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200">
          <CardHeader className="border-b bg-slate-50/50 px-4 py-3 sm:px-6 sm:py-4">
            <div className="flex items-center gap-2">
              {itemType === "Accessory" ? <Package className="h-5 w-5 text-red-600" /> : <Layers className="h-5 w-5 text-red-600" />}
              <CardTitle className="text-lg font-bold">{itemType === "Accessory" ? "Accessories" : "PPF (Paint Protection Film)"}</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-4 p-4 sm:p-6">
            <div className="grid grid-cols-2 gap-2">
              {(["Accessory", "PPF"] as const).map(type => (
                <button
                  key={type}
                  type="button"
                  data-testid={`button-type-${type}`}
                  onClick={() => {
                    setItemType(type);
                    setSelectedAccessoryId("");
                    setSelectedBrandId("");
                    setSelectedRollId("");
                    setUnitPrice("");
                    setTotalAmount("");
                    setQuantity("");
                    setSqft("");
                  }}
                  className={`rounded-md border px-3 py-2.5 text-sm font-semibold transition-colors ${
                    itemType === type ? "border-red-600 bg-red-50 text-red-700" : "border-slate-200 bg-white text-slate-600 hover:border-red-300"
                  }`}
                >
                  {type === "Accessory" ? "Accessory" : "PPF Roll"}
                </button>
              ))}
            </div>

            {itemType === "Accessory" ? (
              <>
                <div className="space-y-1.5">
                  <Label className="text-sm font-semibold text-slate-700">Accessory *</Label>
                  <SearchableSelect
                    data-testid="select-accessory"
                    value={selectedAccessoryId}
                    onValueChange={handleAccessorySelect}
                    placeholder="Select accessory"
                    searchPlaceholder="Search accessory or category..."
                    options={accessories.filter(accessory => accessory.quantity > 0).map(accessory => ({
                      value: accessory.id!,
                      label: `${accessory.name} (${accessory.category}) — ${accessory.quantity} pcs`,
                    }))}
                  />
                  {selectedAccessory && (
                    <p className="text-xs text-muted-foreground">
                      Available: {selectedAccessory.quantity} pcs · Master price: {formatCurrency(selectedAccessory.price)}
                    </p>
                  )}
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label className="text-sm font-semibold text-slate-700">Quantity *</Label>
                    <Input data-testid="input-quantity" type="number" min="1" step="1" value={quantity} onChange={event => setQuantity(event.target.value)} className="h-11" />
                  </div>
                  {variant === "jobCard" ? (
                    <div className="space-y-1.5">
                      <Label className="text-sm font-semibold text-slate-700">Master Total for Quantity</Label>
                      <div className="flex h-11 items-center rounded-md border bg-slate-50 px-3 font-medium text-slate-700">
                        {selectedAccessory
                          ? formatCurrency(selectedAccessory.price * qty)
                          : "Select an accessory"}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <Label className="text-sm font-semibold text-slate-700">Sale Price per Unit (₹) *</Label>
                      <Input data-testid="input-unit-price" type="number" min="0" value={unitPrice} onChange={event => setUnitPrice(event.target.value)} className="h-11" />
                    </div>
                  )}
                </div>
                {variant === "jobCard" && (
                  <div className="space-y-1.5">
                    <Label className="text-sm font-semibold text-slate-700">Customer Total for All Units (₹) *</Label>
                    <Input
                      data-testid="input-accessory-total-amount"
                      type="number"
                      min="0"
                      placeholder={qty > 0 ? `Enter total for ${qty} pcs` : "Enter total customer amount"}
                      value={totalAmount}
                      onChange={event => setTotalAmount(event.target.value)}
                      className="h-11"
                    />
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label className="text-sm font-semibold text-slate-700">PPF Brand *</Label>
                    <SearchableSelect
                      data-testid="select-ppf-brand"
                      value={selectedBrandId}
                      onValueChange={handleBrandSelect}
                      placeholder="Select PPF brand"
                      searchPlaceholder="Search PPF brand..."
                      options={ppfs.filter(brand => (brand.rolls ?? []).some(roll => roll.stock > 0)).map(brand => ({
                        value: brand.id!,
                        label: brand.name,
                      }))}
                    />
                  </div>
                  {selectedBrandId && (
                    <div className="space-y-1.5">
                      <Label className="text-sm font-semibold text-slate-700">PPF Roll *</Label>
                      <SearchableSelect
                        data-testid="select-ppf-roll"
                        value={selectedRollId}
                        onValueChange={setSelectedRollId}
                        placeholder="Select roll"
                        searchPlaceholder="Search roll..."
                        options={(selectedBrand?.rolls ?? []).filter(roll => roll.stock > 0).map(roll => ({
                          value: roll.id!,
                          label: `${roll.name} — ${roll.stock} sqft`,
                        }))}
                      />
                    </div>
                  )}
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label className="text-sm font-semibold text-slate-700">Sqft to Sell *</Label>
                    <Input
                      data-testid="input-sqft"
                      type="number"
                      min="0.1"
                      step="0.1"
                      value={sqft}
                      onChange={event => setSqft(event.target.value)}
                      className="h-11"
                    />
                    {selectedRoll && sqftVal > selectedRoll.stock && (
                      <p className="text-xs text-destructive">Exceeds available stock ({selectedRoll.stock} sqft).</p>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-sm font-semibold text-slate-700">Current Master Price / sqft</Label>
                    <div className="flex h-11 items-center rounded-md border bg-slate-50 px-3 font-medium text-slate-700">
                      {selectedBrand ? formatCurrency(Number(selectedBrand.sellCost) || 0) : "Select a PPF brand"}
                    </div>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-sm font-semibold text-slate-700">Custom Total Amount (₹) *</Label>
                  <Input data-testid="input-total-amount" type="number" min="0" value={totalAmount} onChange={event => setTotalAmount(event.target.value)} className="h-11" />
                  {selectedBrand && sqftVal > 0 && (
                    <p className="text-xs text-muted-foreground">
                      Master price for {sqftVal} sqft: {formatCurrency((Number(selectedBrand.sellCost) || 0) * sqftVal)}. Invoice rate uses your custom total.
                    </p>
                  )}
                </div>
              </>
            )}
          </CardContent>
        </Card>

        <Card className="border-slate-200">
          <CardHeader className="border-b bg-slate-50/50 px-4 py-3 sm:px-6 sm:py-4">
            <CardTitle className="text-lg font-bold">Charges and Notes</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 p-4 sm:p-6">
            <GstSection
              gstType={gstType}
              setGstType={setGstType}
              gstPct={gstPct}
              setGstPct={setGstPct}
              hsnCode={hsnCode}
              setHsnCode={setHsnCode}
              baseAmount={baseAmount}
              showPreview={false}
              compact
            />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-sm font-semibold text-slate-700">Payment Method</Label>
                <Select value={paymentMode} onValueChange={setPaymentMode}>
                  <SelectTrigger data-testid="select-payment-mode" className="h-11"><SelectValue /></SelectTrigger>
                  <SelectContent>{PAYMENT_MODES.map(method => <SelectItem key={method} value={method}>{method}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-sm font-semibold text-slate-700">Notes</Label>
                <Input data-testid="input-notes" placeholder="Additional notes for this resale..." value={notes} onChange={event => setNotes(event.target.value)} className="h-11" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200">
          <CardContent className="space-y-3 p-4 sm:p-6">
            <h3 className="flex items-center gap-2 text-lg font-bold text-slate-800">
              <FileText className="h-5 w-5 text-red-600" />
              Estimated Pricing
            </h3>
            <div className="space-y-3 rounded-lg border bg-slate-50 p-4">
              <div className="flex justify-between text-sm">
                <span className="text-slate-600">
                  {itemType === "Accessory" ? selectedAccessory?.name || "Accessory" : selectedBrand?.name || "PPF"}
                  {itemType === "Accessory" && qty > 1 ? ` × ${qty}` : itemType === "PPF" && sqftVal > 0 ? ` · ${sqftVal} sqft` : ""}
                </span>
                <span className="font-semibold">{formatCurrency(baseAmount)}</span>
              </div>
              <div className="flex justify-between border-t pt-3 text-sm">
                <span className="text-slate-600">{gstType === "None" || gst <= 0 ? "Subtotal" : `${gstType} GST (${gst}%)`}</span>
                <span className="font-semibold">{formatCurrency(baseAmount + gstAmount)}</span>
              </div>
              <div className="flex justify-between border-t pt-3 text-base font-bold">
                <span>Total Estimated Cost</span>
                <span className="text-red-600">{formatCurrency(grandTotal)}</span>
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" onClick={() => { onClose(); resetForm(); }}>Cancel</Button>
          <Button type="button" onClick={handleSubmit} disabled={mutation.isPending} className="bg-red-600 text-white hover:bg-red-700">
            {mutation.isPending ? "Creating..." : "Create Resell Invoice"}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <section id="resell-sale-form" className="rounded-2xl border border-red-100 bg-white shadow-sm overflow-hidden">
        <div className="flex items-start justify-between gap-4 border-b border-border/50 bg-red-50/50 px-5 py-4 sm:px-6">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-foreground">
            <ShoppingCart className="h-4 w-4 text-primary" />
            New Resell Sale
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">Select a previous buyer or enter a new store. Details are saved with the sale for next time.</p>
          </div>
          <Button type="button" variant="ghost" size="icon" aria-label="Close sale form"
            onClick={() => { onClose(); resetForm(); }}>
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="space-y-5 p-5 sm:p-6">
          {/* Item Type */}
          <div className="space-y-1.5">
            <Label>Item Type <span className="text-destructive">*</span></Label>
            <div className="grid grid-cols-2 gap-2">
              {(["Accessory", "PPF"] as const).map(t => (
                <button key={t} type="button" data-testid={`button-type-${t}`}
                  onClick={() => {
                    setItemType(t);
                    setSelectedAccessoryId(""); setSelectedBrandId(""); setSelectedRollId("");
                    setUnitPrice(""); setTotalAmount(""); setQuantity(""); setSqft("");
                  }}
                  className={`rounded-lg border px-3 py-2.5 text-sm font-medium transition-all flex items-center gap-2
                    ${itemType === t ? "border-primary bg-primary/5 text-primary" : "border-border text-muted-foreground hover:border-primary/40"}`}>
                  {t === "Accessory" ? <Package className="h-4 w-4" /> : <Layers className="h-4 w-4" />}
                  {t === "Accessory" ? "Accessory" : "PPF Roll"}
                </button>
              ))}
            </div>
          </div>

          {/* Date + Phone */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Date <span className="text-destructive">*</span></Label>
              <Input data-testid="input-date" type="date" value={date} onChange={e => setDate(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Buyer Phone</Label>
              <Input data-testid="input-buyer-phone" placeholder="9876543210" maxLength={10}
                value={buyerPhone} onChange={e => setBuyerPhone(e.target.value.replace(/\D/g, ""))} />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Buyer Name / Company <span className="text-destructive">*</span></Label>
            <div className="relative">
              <Input data-testid="input-buyer-name" placeholder="Search existing buyer or enter a new company"
                value={buyerName} autoComplete="off"
                onFocus={() => setBuyerMenuOpen(true)}
                onBlur={() => setBuyerMenuOpen(false)}
                onChange={e => { setBuyerName(e.target.value); setBuyerMenuOpen(true); }} />
              {buyerMenuOpen && matchingBuyers.length > 0 && (
                <div className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-lg border bg-white p-1 shadow-lg">
                  {matchingBuyers.map(buyer => (
                    <button key={buyer.key} type="button"
                      onMouseDown={e => e.preventDefault()}
                      onClick={() => selectBuyer(buyer)}
                      className="flex w-full items-center justify-between rounded-md px-3 py-2 text-left hover:bg-muted/60">
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">{buyer.name}</span>
                        <span className="block text-xs text-muted-foreground">{buyer.phone || "No phone recorded"} · {buyer.sales.length} sale{buyer.sales.length === 1 ? "" : "s"}</span>
                      </span>
                      <span className="ml-3 whitespace-nowrap text-xs font-semibold text-emerald-700">{formatCurrency(buyer.totalValue)}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            {buyerName.trim() && !matchingBuyers.some(buyer => buyer.name.toLowerCase() === buyerName.trim().toLowerCase()) && (
              <p className="text-xs text-muted-foreground">New buyer — their details will be available to reuse after this sale is saved.</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label>Buyer GSTIN <span className="text-muted-foreground font-normal">(optional)</span></Label>
            <Input data-testid="input-buyer-gstin" placeholder="22AAAAA0000A1Z5" maxLength={15}
              value={buyerGstin} onChange={e => setBuyerGstin(e.target.value.toUpperCase())} />
          </div>

          {/* Accessory Fields */}
          {itemType === "Accessory" && (
            <>
              <div className="space-y-1.5">
                <Label>Select Accessory <span className="text-destructive">*</span></Label>
                <SearchableSelect
                  data-testid="select-accessory"
                  value={selectedAccessoryId}
                  onValueChange={handleAccessorySelect}
                  placeholder="Choose an accessory…"
                  searchPlaceholder="Search accessory or category…"
                  options={accessories.filter(a => a.quantity > 0).map(a => ({
                    value: a.id!,
                    label: `${a.name} (${a.category}) — ${a.quantity} pcs`,
                  }))}
                />
                {accessories.every(accessory => accessory.quantity <= 0) && (
                  <p className="text-xs text-muted-foreground">No accessories are currently in stock.</p>
                )}
                {selectedAccessory && (
                  <p className="text-xs text-muted-foreground">
                    Available: <span className={`font-semibold ${selectedAccessory.quantity <= 5 ? "text-amber-600" : "text-emerald-600"}`}>
                      {selectedAccessory.quantity} pcs
                    </span> · Master price: {formatCurrency(selectedAccessory.price)}
                  </p>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Quantity (pcs) <span className="text-destructive">*</span></Label>
                  <Input data-testid="input-quantity" type="number" min="1"
                    placeholder="0" value={quantity} onChange={e => setQuantity(e.target.value)} />
                  {selectedAccessory && qty > selectedAccessory.quantity && (
                    <p className="text-xs text-destructive flex items-center gap-1">
                      <AlertTriangle className="h-3 w-3" />Exceeds available stock
                    </p>
                  )}
                </div>
                <div className="space-y-1.5">
                  <Label>Unit Price (₹) <span className="text-destructive">*</span></Label>
                  <Input data-testid="input-unit-price" type="number" min="0" placeholder="0"
                    value={unitPrice} onChange={e => setUnitPrice(e.target.value)} />
                </div>
              </div>
              {/* Auto-calculated total for Accessory */}
              {baseAmount > 0 && (
                <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 flex items-center justify-between">
                  <span className="text-xs text-emerald-700 font-medium">Total Amount (auto)</span>
                  <span className="text-sm font-bold text-emerald-800">{formatCurrency(baseAmount)}</span>
                </div>
              )}
            </>
          )}

          {/* PPF Fields */}
          {itemType === "PPF" && (
            <>
              <div className="space-y-1.5">
                <Label>PPF Brand <span className="text-destructive">*</span></Label>
                <SearchableSelect
                  data-testid="select-ppf-brand"
                  value={selectedBrandId}
                  onValueChange={handleBrandSelect}
                  placeholder="Select brand…"
                  searchPlaceholder="Search PPF brand…"
                  options={ppfs.filter(brand => (brand.rolls ?? []).some(roll => roll.stock > 0))
                    .map(brand => ({ value: brand.id!, label: `${brand.name} (${brand.rolls?.length ?? 0} rolls)` }))}
                />
                {ppfs.length === 0 && <p className="text-xs text-muted-foreground">No PPF brands found in inventory.</p>}
              </div>

              {selectedBrandId && (
                <div className="space-y-1.5">
                  <Label>PPF Roll <span className="text-destructive">*</span></Label>
                  <SearchableSelect
                    data-testid="select-ppf-roll"
                    value={selectedRollId}
                    onValueChange={setSelectedRollId}
                    placeholder="Select roll…"
                    searchPlaceholder="Search roll…"
                    options={(selectedBrand?.rolls ?? [])
                      .filter(r => r.stock > 0)
                      .map(r => ({ value: r.id!, label: `${r.name} — ${r.stock} sqft` }))}
                  />
                  {selectedRoll && (
                    <p className="text-xs text-muted-foreground">
                      Available: <span className={`font-semibold ${selectedRoll.stock <= 10 ? "text-amber-600" : "text-purple-600"}`}>
                        {selectedRoll.stock} sqft
                      </span>
                    </p>
                  )}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Sqft to sell <span className="text-destructive">*</span></Label>
                  <Input data-testid="input-sqft" type="number" min="0.1" step="0.1"
                    placeholder="0.0" value={sqft} onChange={e => setSqft(e.target.value)}
                    className={selectedRoll && sqftVal > selectedRoll.stock ? "border-destructive focus-visible:ring-destructive" : ""} />
                  {selectedRoll && sqftVal > selectedRoll.stock && (
                    <p className="text-xs text-destructive flex items-center gap-1">
                      <AlertTriangle className="h-3 w-3" />Exceeds available stock ({selectedRoll.stock} sqft)
                    </p>
                  )}
                </div>
                <div className="space-y-1.5">
                  <Label>Current Master Price / sqft</Label>
                  <div className="flex h-10 items-center rounded-md border bg-muted/30 px-3 text-sm font-semibold">
                    {selectedBrand ? formatCurrency(Number(selectedBrand.sellCost) || 0) : "Select a PPF brand"}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Custom Total Amount (₹) <span className="text-destructive">*</span></Label>
                <Input data-testid="input-total-amount" type="number" min="0" placeholder="Enter total amount"
                  value={totalAmount} onChange={e => setTotalAmount(e.target.value)} />
                {selectedBrand && sqftVal > 0 && (
                  <p className="text-xs text-muted-foreground">
                    Master-price reference for {sqftVal} sqft: {formatCurrency((Number(selectedBrand.sellCost) || 0) * sqftVal)}. The invoice rate is calculated from your custom total.
                  </p>
                )}
              </div>
            </>
          )}

          {/* GST Section */}
          <GstSection
            gstType={gstType} setGstType={setGstType}
            gstPct={gstPct} setGstPct={setGstPct}
            hsnCode={hsnCode} setHsnCode={setHsnCode}
            baseAmount={baseAmount}
          />

          {/* Payment Mode */}
          <div className="space-y-1.5">
            <Label>Payment Mode</Label>
            <Select value={paymentMode} onValueChange={setPaymentMode}>
              <SelectTrigger data-testid="select-payment-mode"><SelectValue /></SelectTrigger>
              <SelectContent>
                {PAYMENT_MODES.map(m => <SelectItem key={m} value={m}>{m}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Notes (optional)</Label>
            <Input data-testid="input-notes" placeholder="Any additional notes…" value={notes} onChange={e => setNotes(e.target.value)} />
          </div>

          <div className="flex flex-col-reverse gap-2 border-t border-border/40 pt-4 sm:flex-row sm:justify-end">
            <Button variant="outline" type="button" onClick={() => { onClose(); resetForm(); }}>Cancel</Button>
            <Button data-testid="button-create-resell" onClick={handleSubmit} disabled={mutation.isPending}
              className="bg-primary hover:bg-primary/90">
              {mutation.isPending ? "Saving sale…" : "Save Resell Sale"}
            </Button>
          </div>
        </div>
    </section>
  );
}

// ── EDIT RESELL DIALOG ────────────────────────────────────────────────────────
export function EditResellDialog({ order, onClose }: { order: ResellOrder | null; onClose: () => void }) {
  const { toast } = useToast();
  const [date, setDate] = useState(order?.date ?? "");
  const [buyerName, setBuyerName] = useState(order?.buyerName ?? "");
  const [buyerPhone, setBuyerPhone] = useState(order?.buyerPhone ?? "");
  const [buyerGstin, setBuyerGstin] = useState(order?.buyerGstin ?? "");
  const [quantity, setQuantity] = useState(order?.quantity?.toString() ?? "");
  const [sqft, setSqft] = useState(order?.sqft?.toString() ?? "");
  const [unitPrice, setUnitPrice] = useState(order?.unitPrice?.toString() ?? "");
  const [totalAmount, setTotalAmount] = useState(order?.totalAmount?.toString() ?? ""); // PPF only
  const [paymentMode, setPaymentMode] = useState(order?.paymentMode ?? "Cash");
  const [notes, setNotes] = useState(order?.notes ?? "");
  const [gstType, setGstType] = useState<"None" | "Internal" | "External">((order?.gstType as any) ?? "None");
  const [gstPct, setGstPct] = useState((order?.gstPercentage ?? 0) > 0 ? String(order?.gstPercentage ?? "") : "");
  const [hsnCode, setHsnCode] = useState(order?.hsnCode ?? "");

  const qty = parseFloat(quantity) || 0;
  const unitPriceVal = parseFloat(unitPrice) || 0;
  const totalAmountVal = parseFloat(totalAmount) || 0;

  // Accessory: auto-calculate; PPF: manual
  const baseAmount = order?.itemType === "Accessory" ? qty * unitPriceVal : totalAmountVal;

  const gst = parseFloat(gstPct) || 0;
  const half = gst / 2;
  const gstAmount = gstType !== "None" ? Math.round(baseAmount * gst / 100) : 0;
  const grandTotal = baseAmount + gstAmount;

  const mutation = useMutation({
    mutationFn: (data: any) => apiRequest("PATCH", `/api/resell/${order?.id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/resell"] });
      queryClient.invalidateQueries({ queryKey: ["/api/masters/accessories"] });
      queryClient.invalidateQueries({ queryKey: ["/api/masters/ppf"] });
      toast({ title: "Resell entry updated successfully" });
      onClose();
    },
    onError: (err: any) => {
      toast({ title: err?.message || "Failed to update entry", variant: "destructive" });
    },
  });

  const handleSubmit = () => {
    if (!buyerName.trim()) { toast({ title: "Buyer name is required", variant: "destructive" }); return; }
    if (!date) { toast({ title: "Date is required", variant: "destructive" }); return; }
    if (baseAmount <= 0) { toast({ title: "Amount must be greater than 0", variant: "destructive" }); return; }

    const payload: any = {
      date, buyerName, buyerPhone, buyerGstin,
      unitPrice: unitPriceVal,
      totalAmount: baseAmount,
      paymentMode, notes,
      gstType,
      gstPercentage: gstType !== "None" ? gst : 0,
      cgstPercentage: gstType === "Internal" ? half : 0,
      sgstPercentage: gstType === "Internal" ? half : 0,
      igstPercentage: gstType === "External" ? gst : 0,
      gstAmount,
      grandTotal,
      hsnCode,
    };
    if (order?.itemType === "Accessory") {
      payload.quantity = parseInt(quantity) || 0;
    } else {
      payload.sqft = parseFloat(sqft) || 0;
    }
    mutation.mutate(payload);
  };

  if (!order) return null;

  return (
    <Dialog open={!!order} onOpenChange={o => { if (!o) onClose(); }}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Pencil className="h-4 w-4 text-primary" />
            Edit Resell Sale
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-1">
          <div className="rounded-lg bg-muted/30 border border-border/40 px-4 py-3 space-y-1">
            <p className="text-xs text-muted-foreground font-medium uppercase tracking-wide">Item (read-only)</p>
            {order.itemType === "Accessory" ? (
              <p className="text-sm font-semibold text-foreground">{order.accessoryName}
                <span className="text-xs text-muted-foreground font-normal ml-1">({order.accessoryCategory})</span>
              </p>
            ) : (
              <p className="text-sm font-semibold text-foreground">{order.ppfRollName}
                <span className="text-xs text-muted-foreground font-normal ml-1">· {order.ppfBrandName}</span>
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Date <span className="text-destructive">*</span></Label>
              <Input data-testid="edit-input-date" type="date" value={date} onChange={e => setDate(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Buyer Phone</Label>
              <Input data-testid="edit-input-phone" placeholder="9876543210" maxLength={10}
                value={buyerPhone} onChange={e => setBuyerPhone(e.target.value.replace(/\D/g, ""))} />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Buyer Name / Company <span className="text-destructive">*</span></Label>
            <Input data-testid="edit-input-buyer" placeholder="Company or supplier name" value={buyerName}
              onChange={e => setBuyerName(e.target.value)} />
          </div>

          <div className="space-y-1.5">
            <Label>Buyer GSTIN <span className="text-muted-foreground font-normal">(optional)</span></Label>
            <Input data-testid="edit-input-gstin" placeholder="22AAAAA0000A1Z5" maxLength={15}
              value={buyerGstin} onChange={e => setBuyerGstin(e.target.value.toUpperCase())} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            {order.itemType === "Accessory" ? (
              <div className="space-y-1.5">
                <Label>Quantity (pcs) <span className="text-destructive">*</span></Label>
                <Input data-testid="edit-input-qty" type="number" min="1" placeholder="0"
                  value={quantity} onChange={e => setQuantity(e.target.value)} />
              </div>
            ) : (
              <div className="space-y-1.5">
                <Label>Sqft to sell <span className="text-destructive">*</span></Label>
                <Input data-testid="edit-input-sqft" type="number" min="0.1" step="0.1" placeholder="0.0"
                  value={sqft} onChange={e => setSqft(e.target.value)} />
              </div>
            )}
            <div className="space-y-1.5">
              <Label>{order.itemType === "Accessory" ? "Unit Price (₹)" : "Price per sqft (₹)"} <span className="text-destructive">*</span></Label>
              <Input data-testid="edit-input-price" type="number" min="0" placeholder="0"
                value={unitPrice} onChange={e => setUnitPrice(e.target.value)} />
            </div>
          </div>

          {/* Accessory: auto-calculated total */}
          {order.itemType === "Accessory" && baseAmount > 0 && (
            <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 flex items-center justify-between">
              <span className="text-xs text-emerald-700 font-medium">Total Amount (auto)</span>
              <span className="text-sm font-bold text-emerald-800">{formatCurrency(baseAmount)}</span>
            </div>
          )}

          {/* PPF: manual total amount */}
          {order.itemType === "PPF" && (
            <div className="space-y-1.5">
              <Label>Total Amount (₹) <span className="text-destructive">*</span></Label>
              <Input data-testid="edit-input-total" type="number" min="0" placeholder="Enter total amount"
                value={totalAmount} onChange={e => setTotalAmount(e.target.value)} />
            </div>
          )}

          <GstSection
            gstType={gstType} setGstType={setGstType}
            gstPct={gstPct} setGstPct={setGstPct}
            hsnCode={hsnCode} setHsnCode={setHsnCode}
            baseAmount={baseAmount}
          />

          <div className="space-y-1.5">
            <Label>Payment Mode</Label>
            <Select value={paymentMode} onValueChange={setPaymentMode}>
              <SelectTrigger data-testid="edit-select-payment"><SelectValue /></SelectTrigger>
              <SelectContent>
                {PAYMENT_MODES.map(m => <SelectItem key={m} value={m}>{m}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Notes (optional)</Label>
            <Input data-testid="edit-input-notes" placeholder="Any additional notes…" value={notes}
              onChange={e => setNotes(e.target.value)} />
          </div>

          <div className="flex gap-2 pt-1">
            <Button variant="outline" className="flex-1" onClick={onClose}>Cancel</Button>
            <Button data-testid="button-save-edit" onClick={handleSubmit} disabled={mutation.isPending}
              className="flex-1 bg-primary hover:bg-primary/90">
              {mutation.isPending ? "Saving…" : "Save Changes"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ── RESELL INVOICE PRINT COMPONENT ────────────────────────────────────────────
export function ResellPrintableInvoice({ order }: { order: ResellOrder }) {
  const gstRate = order.gstPercentage ?? 0;
  const gstType = order.gstType ?? "None";
  const baseAmount = order.totalAmount;
  const calculatedGst = gstType !== "None" ? Math.round(baseAmount * gstRate / 100) : 0;
  const gstAmount = order.gstAmount > 0 ? order.gstAmount : calculatedGst;
  const grandTotal = order.grandTotal > 0 ? order.grandTotal : baseAmount + gstAmount;
  const halfGst = gstRate / 2;
  const cgstAmount = Math.round(gstAmount / 2);
  const sgstAmount = gstAmount - cgstAmount;

  const itemName = order.itemType === "Accessory"
    ? `${order.accessoryName}${order.accessoryCategory ? ` (${order.accessoryCategory})` : ""}`
    : `${order.ppfRollName} — ${order.ppfBrandName}`;

  const qtyDisplay = order.itemType === "Accessory"
    ? `${order.quantity} pcs`
    : `${order.sqft} sqft`;

  return (
    <div className="bg-white p-8 font-sans text-slate-900" style={{ minWidth: 640 }} id="resell-printable-invoice">
      {/* Header */}
      <div className="flex justify-between items-start border-b-2 border-red-600 pb-6 mb-6">
        <div className="space-y-3">
          <img src={autoGammaLogo} alt="Auto Gamma" className="h-16 object-contain" />
          <div className="text-sm text-slate-600 space-y-0.5 max-w-xs">
            <p><span className="font-semibold text-slate-700">ADDRESS:</span> {BUSINESS_INFO.address}</p>
            <p><span className="font-semibold text-slate-700">CONTACT:</span> {BUSINESS_INFO.phone}</p>
            <p><span className="font-semibold text-slate-700">MAIL:</span> {BUSINESS_INFO.email}</p>
            <p><span className="font-semibold text-slate-700">WEBSITE:</span> {BUSINESS_INFO.website}</p>
          </div>
        </div>
        <div className="text-right space-y-2">
          <p className="text-xs font-bold text-red-600 uppercase tracking-widest">Resell Invoice</p>
          <p className="text-2xl font-bold text-slate-900">
            #{order.invoiceNo || order.id?.slice(-6).toUpperCase()}
          </p>
          <p className="text-slate-600">
            {new Date(order.date).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}
          </p>
          <p className="text-xs font-bold text-slate-700">GST: {BUSINESS_INFO.gst}</p>
        </div>
      </div>

      {/* Bill To */}
      <div className="grid grid-cols-2 gap-8 mb-6 bg-slate-50 p-4 rounded-lg">
        <div className="space-y-2">
          <p className="text-xs font-bold text-red-600 uppercase tracking-widest">Bill To</p>
          <p className="text-xl font-bold text-slate-900">{order.buyerName}</p>
          {order.buyerPhone && <p className="text-slate-600">{order.buyerPhone}</p>}
          {order.buyerGstin && (
            <p className="text-slate-600 text-sm"><span className="font-semibold">GSTIN:</span> {order.buyerGstin}</p>
          )}
        </div>
        <div className="text-right space-y-1">
          <p className="text-xs font-bold text-red-600 uppercase tracking-widest">Payment</p>
          <p className="text-sm text-slate-700 font-semibold">{order.paymentMode}</p>
        </div>
      </div>

      {/* Items Table */}
      <div className="mb-6">
        <p className="text-xs font-bold text-red-600 uppercase tracking-widest mb-3">Items</p>
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="bg-slate-900 text-white">
              <th className="text-left p-3 font-bold rounded-tl">Sr.</th>
              <th className="text-left p-3 font-bold">Description</th>
              <th className="text-left p-3 font-bold">Type</th>
              <th className="text-left p-3 font-bold">HSN</th>
              <th className="text-right p-3 font-bold">Rate</th>
              <th className="text-center p-3 font-bold">Qty</th>
              <th className="text-right p-3 font-bold rounded-tr">Amount</th>
            </tr>
          </thead>
          <tbody>
            <tr className="bg-white border-b border-slate-200">
              <td className="p-3 text-slate-600">1</td>
              <td className="p-3 font-semibold text-slate-900">{itemName}</td>
              <td className="p-3">
                <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-700 text-xs uppercase font-medium">
                  {order.itemType}
                </span>
              </td>
              <td className="p-3 font-mono text-xs text-slate-600">{order.hsnCode || "—"}</td>
              <td className="p-3 text-right">₹{order.unitPrice.toLocaleString()}</td>
              <td className="p-3 text-center">{qtyDisplay}</td>
              <td className="p-3 text-right font-bold">₹{baseAmount.toLocaleString()}</td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Summary */}
      <div className="flex justify-end">
        <div className="w-full max-w-sm space-y-2 bg-slate-50 p-4 rounded-lg border border-slate-200">
          <div className="flex justify-between text-slate-600 pb-2 border-b border-slate-200">
            <span className="font-medium">Base Amount</span>
            <span className="font-bold">₹{baseAmount.toLocaleString()}</span>
          </div>

          {gstType !== "None" && gstRate > 0 && (
            gstType === "Internal" ? (
              <>
                <div className="flex justify-between text-slate-600">
                  <span className="font-medium">(+) CGST: {halfGst.toFixed(2)}%</span>
                  <span className="font-bold">₹{cgstAmount.toLocaleString()}</span>
                </div>
                <div className="flex justify-between text-slate-600 pb-2 border-b border-slate-200">
                  <span className="font-medium">(+) SGST: {halfGst.toFixed(2)}%</span>
                  <span className="font-bold">₹{sgstAmount.toLocaleString()}</span>
                </div>
              </>
            ) : (
              <div className="flex justify-between text-slate-600 pb-2 border-b border-slate-200">
                <span className="font-medium">(+) IGST: {gstRate}%</span>
                <span className="font-bold">₹{gstAmount.toLocaleString()}</span>
              </div>
            )
          )}

          <div className="flex justify-between items-center pt-2 text-xl font-black text-red-600">
            <span className="uppercase tracking-tighter">Grand Total</span>
            <span>₹{grandTotal.toLocaleString()}</span>
          </div>
        </div>
      </div>

      {/* Notes */}
      {order.notes && (
        <div className="mt-6 p-3 bg-slate-50 rounded-lg border border-slate-200">
          <p className="text-xs font-semibold text-slate-600 uppercase tracking-wide mb-1">Notes</p>
          <p className="text-sm text-slate-700">{order.notes}</p>
        </div>
      )}

      {/* Footer */}
      <div className="mt-8 pt-4 border-t border-slate-200">
        <p className="text-xs text-slate-500 italic">
          This is a computer-generated invoice for resell / supply transaction.
        </p>
        <div className="mt-6 text-center">
          <p className="text-lg font-bold text-slate-700">Thank You For Your Business</p>
        </div>
      </div>
    </div>
  );
}

// ── RESELL INVOICE DIALOG ─────────────────────────────────────────────────────
export function ResellInvoiceDialog({ order, onClose }: { order: ResellOrder | null; onClose: () => void }) {
  const { toast } = useToast();
  const printRef = useRef<HTMLDivElement>(null);

  if (!order) return null;

  const handlePrint = () => {
    const content = printRef.current;
    if (!content) return;
    const printWindow = window.open("", "_blank");
    if (!printWindow) return;
    printWindow.document.write(`
      <!DOCTYPE html><html><head>
      <title>Resell Invoice ${order.invoiceNo || order.id}</title>
      <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { font-family: sans-serif; }
        @media print { @page { size: A4; margin: 10mm; } }
      </style>
      </head><body>${content.innerHTML}</body></html>
    `);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => { printWindow.print(); printWindow.close(); }, 400);
  };

  const handleDownloadPDF = async () => {
    const content = printRef.current;
    if (!content) return;
    try {
      toast({ title: "Generating PDF…", description: "Please wait." });
      const canvas = await html2canvas(content, {
        scale: 2, useCORS: true, logging: false, backgroundColor: "#ffffff",
      });
      const imgData = canvas.toDataURL("image/png");
      const printWindow = window.open('', '_blank');
      if (printWindow) {
        printWindow.document.write(`<html><head><title>Resell_Invoice_${order.invoiceNo || order.id}</title><style>body{margin:0;padding:0;}img{width:100%;height:auto;display:block;}@media print{body{margin:0;}}</style></head><body><img src="${imgData}" /></body></html>`);
        printWindow.document.close();
        printWindow.focus();
        setTimeout(() => { printWindow.print(); printWindow.close(); }, 500);
      }
      toast({ title: "PDF Downloaded!" });
    } catch {
      toast({ title: "Error", description: "Failed to generate PDF.", variant: "destructive" });
    }
  };

  const handleWhatsApp = async () => {
    await handleDownloadPDF();
    let phone = (order.buyerPhone ?? "").replace(/\D/g, "");
    if (!phone) { toast({ title: "No buyer phone number on record" }); return; }
    if (phone.startsWith("0")) phone = "91" + phone.substring(1);
    else if (!phone.startsWith("91")) phone = "91" + phone;
    const gstAmount = order.gstType !== "None" ? Math.round(order.totalAmount * (order.gstPercentage ?? 0) / 100) : 0;
    const grandTotal = order.totalAmount + gstAmount;
    const msg = encodeURIComponent(
      `Hello ${order.buyerName},\n\nPlease find your resell invoice #${order.invoiceNo || order.id} for ₹${grandTotal.toLocaleString()}.\n\nThank you for choosing Auto Gamma!`
    );
    window.open(`https://web.whatsapp.com/send?phone=${phone}&text=${msg}`, "_blank");
  };

  return (
    <Dialog open={!!order} onOpenChange={o => { if (!o) onClose(); }}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto p-0">
        <DialogHeader className="px-6 pt-5 pb-3 border-b border-border/40">
          <div className="flex items-center justify-between">
            <DialogTitle className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-primary" />
              Resell Invoice {order.invoiceNo ? `#${order.invoiceNo}` : ""}
            </DialogTitle>
            <div className="flex items-center gap-2 mr-6">
              <Button variant="outline" size="sm" onClick={handlePrint} data-testid="button-print-invoice">
                <Printer className="h-3.5 w-3.5 mr-1.5" />Print
              </Button>
              <Button variant="outline" size="sm" onClick={handleDownloadPDF} data-testid="button-download-pdf">
                <Download className="h-3.5 w-3.5 mr-1.5" />PDF
              </Button>
              {order.buyerPhone && (
                <Button size="sm" className="bg-green-600 hover:bg-green-700 text-white" onClick={handleWhatsApp} data-testid="button-whatsapp">
                  WhatsApp
                </Button>
              )}
            </div>
          </div>
        </DialogHeader>

        <div className="px-6 py-4 overflow-auto">
          <div ref={printRef}>
            <ResellPrintableInvoice order={order} />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ── MAIN PAGE ─────────────────────────────────────────────────────────────────
export default function ResellPage() {
  const { toast } = useToast();
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editOrder, setEditOrder] = useState<ResellOrder | null>(null);
  const [invoiceOrder, setInvoiceOrder] = useState<ResellOrder | null>(null);
  const [orderToDelete, setOrderToDelete] = useState<ResellOrder | null>(null);
  const [search, setSearch] = useState("");
  const [filterType, setFilterType] = useState("all");
  const [filterPayment, setFilterPayment] = useState("all");
  const [page, setPage] = useState(1);

  const { data: orders = [], isLoading: ordersLoading } = useQuery<ResellOrder[]>({
    queryKey: ["/api/resell"],
  });
  const { data: accessories = [], isLoading: accLoading } = useQuery<AccessoryMaster[]>({
    queryKey: ["/api/masters/accessories"],
  });
  const { data: ppfs = [], isLoading: ppfLoading } = useQuery<PPFMaster[]>({
    queryKey: ["/api/masters/ppf"],
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiRequest("DELETE", `/api/resell/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/resell"] });
      toast({ title: "Resell entry deleted" });
    },
    onError: () => toast({ title: "Failed to delete entry", variant: "destructive" }),
  });

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return orders.filter(o => {
      const matchSearch = !q ||
        o.buyerName.toLowerCase().includes(q) ||
        (o.buyerPhone ?? "").includes(q) ||
        (o.accessoryName ?? "").toLowerCase().includes(q) ||
        (o.ppfBrandName ?? "").toLowerCase().includes(q) ||
        (o.ppfRollName ?? "").toLowerCase().includes(q) ||
        (o.invoiceNo ?? "").toLowerCase().includes(q);
      const matchType = filterType === "all" || o.itemType === filterType;
      const matchPayment = filterPayment === "all" || o.paymentMode === filterPayment;
      return matchSearch && matchType && matchPayment;
    });
  }, [orders, search, filterType, filterPayment]);

  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <Layout>
      <div className="p-6 space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-3xl font-display font-bold tracking-tight text-foreground">Resell</h1>
            <p className="text-sm text-muted-foreground mt-1">
              Sell accessories and PPF rolls to other companies and suppliers
            </p>
          </div>
          <Button data-testid="button-new-resell" onClick={() => setIsCreateOpen(true)} className="bg-primary hover:bg-primary/90">
            <Plus className="h-4 w-4 mr-2" />New Resell Sale
          </Button>
        </div>

        {/* Inventory Overview */}
        {(accLoading || ppfLoading) ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {[1, 2].map(i => (
              <div key={i} className="rounded-xl border border-border/60 bg-background h-36 animate-pulse" />
            ))}
          </div>
        ) : (
          <InventoryOverview accessories={accessories} ppfs={ppfs} />
        )}

        {/* Summary Stats */}
        {orders.length > 0 && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { label: "Total Sales", value: orders.length, sub: "all time", icon: ShoppingCart, color: "bg-blue-100 text-blue-600" },
              { label: "Total Revenue", value: formatCurrency(orders.reduce((s, o) => s + (o.grandTotal || o.totalAmount), 0)), sub: "incl. GST", icon: IndianRupee, color: "bg-emerald-100 text-emerald-600" },
              { label: "Accessory Sales", value: orders.filter(o => o.itemType === "Accessory").length, sub: "entries", icon: Package, color: "bg-orange-100 text-orange-600" },
              { label: "PPF Sales", value: orders.filter(o => o.itemType === "PPF").length, sub: "entries", icon: Layers, color: "bg-purple-100 text-purple-600" },
            ].map(s => (
              <div key={s.label} className="rounded-xl border border-border/60 bg-background px-4 py-3.5 flex items-center gap-3">
                <div className={`w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 ${s.color}`}>
                  <s.icon className="h-4 w-4" />
                </div>
                <div>
                  <p className="font-bold text-lg text-foreground leading-tight">{s.value}</p>
                  <p className="text-[10px] text-muted-foreground uppercase tracking-wide">{s.label}</p>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Filters + Search */}
        <div className="flex gap-3 items-center flex-wrap">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground h-4 w-4" />
            <Input data-testid="input-search" placeholder="Search buyer, product, invoice…"
              className="pl-10" value={search}
              onChange={e => { setSearch(e.target.value); setPage(1); }} />
          </div>
          <Select value={filterType} onValueChange={v => { setFilterType(v); setPage(1); }}>
            <SelectTrigger className="w-[150px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Items</SelectItem>
              <SelectItem value="Accessory">Accessories</SelectItem>
              <SelectItem value="PPF">PPF Rolls</SelectItem>
            </SelectContent>
          </Select>
          <Select value={filterPayment} onValueChange={v => { setFilterPayment(v); setPage(1); }}>
            <SelectTrigger className="w-[150px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Payments</SelectItem>
              {PAYMENT_MODES.map(m => <SelectItem key={m} value={m}>{m}</SelectItem>)}
            </SelectContent>
          </Select>
          {(search || filterType !== "all" || filterPayment !== "all") && (
            <Button variant="ghost" size="sm" className="h-9 text-muted-foreground"
              onClick={() => { setSearch(""); setFilterType("all"); setFilterPayment("all"); setPage(1); }}>
              <X className="h-3.5 w-3.5 mr-1" />Clear
            </Button>
          )}
        </div>

        {/* Orders Table */}
        <div className="rounded-xl border border-border/60 overflow-hidden bg-background shadow-sm">
          <div className="grid grid-cols-12 gap-2 px-5 py-2.5 bg-muted/30 border-b border-border/40 text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">
            <span className="col-span-1">Date</span>
            <span className="col-span-2">Buyer</span>
            <span className="col-span-1">Type</span>
            <span className="col-span-2">Item</span>
            <span className="col-span-1">Qty/Sqft</span>
            <span className="col-span-1">GST</span>
            <span className="col-span-2">Total</span>
            <span className="col-span-1">Invoice</span>
            <span className="col-span-1 text-right">Actions</span>
          </div>

          {ordersLoading ? (
            <div className="py-16 flex flex-col items-center gap-3 text-muted-foreground">
              <div className="h-6 w-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
              <span className="text-sm">Loading orders…</span>
            </div>
          ) : paginated.length === 0 ? (
            <div className="py-20 flex flex-col items-center gap-3 text-muted-foreground">
              <ShoppingCart className="h-10 w-10 opacity-25" />
              <p className="text-base font-medium">
                {orders.length === 0 ? "No resell entries yet" : "No entries match your filters"}
              </p>
              {orders.length === 0 && (
                <Button size="sm" variant="outline" onClick={() => setIsCreateOpen(true)}>
                  <Plus className="h-3.5 w-3.5 mr-1" />Create First Sale
                </Button>
              )}
            </div>
          ) : (
            paginated.map((order, i) => {
              const gstAmt = order.gstType !== "None" ? Math.round(order.totalAmount * (order.gstPercentage ?? 0) / 100) : 0;
              const grand = (order.grandTotal && order.grandTotal > 0) ? order.grandTotal : order.totalAmount + gstAmt;
              return (
                <div key={order.id}
                  data-testid={`row-resell-${order.id}`}
                  className={`grid grid-cols-12 gap-2 px-5 py-3.5 items-center text-sm
                    ${i < paginated.length - 1 ? "border-b border-border/40" : ""}`}>

                  <div className="col-span-1 text-xs text-muted-foreground whitespace-nowrap">
                    {new Date(order.date).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "2-digit" })}
                  </div>

                  <div className="col-span-2 min-w-0">
                    <p className="font-medium text-foreground truncate text-xs">{order.buyerName}</p>
                    {order.buyerPhone && <p className="text-[10px] text-muted-foreground">{order.buyerPhone}</p>}
                  </div>

                  <div className="col-span-1">
                    <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${
                      order.itemType === "Accessory" ? "bg-blue-100 text-blue-700" : "bg-purple-100 text-purple-700"
                    }`}>
                      {order.itemType === "Accessory" ? "ACC" : "PPF"}
                    </span>
                  </div>

                  <div className="col-span-2 min-w-0">
                    {order.itemType === "Accessory" ? (
                      <>
                        <p className="font-medium text-foreground truncate text-xs">{order.accessoryName}</p>
                        <p className="text-[10px] text-muted-foreground">{order.accessoryCategory}</p>
                      </>
                    ) : (
                      <>
                        <p className="font-medium text-foreground truncate text-xs">{order.ppfRollName}</p>
                        <p className="text-[10px] text-muted-foreground">{order.ppfBrandName}</p>
                      </>
                    )}
                  </div>

                  <div className="col-span-1 text-xs font-semibold text-foreground">
                    {order.itemType === "Accessory" ? `${order.quantity} pcs` : `${order.sqft} sqft`}
                  </div>

                  <div className="col-span-1">
                    {order.gstType && order.gstType !== "None" && (order.gstPercentage ?? 0) > 0 ? (
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-700">
                        {order.gstType === "Internal" ? "CGST+SGST" : "IGST"} {order.gstPercentage}%
                      </span>
                    ) : (
                      <span className="text-[10px] text-muted-foreground">—</span>
                    )}
                  </div>

                  <div className="col-span-2">
                    <p className="font-bold text-sm text-foreground">{formatCurrency(grand)}</p>
                    <p className="text-[10px] text-muted-foreground">{order.paymentMode}</p>
                  </div>

                  <div className="col-span-1">
                    {order.invoiceNo ? (
                      <span className="text-[10px] font-mono text-primary">{order.invoiceNo}</span>
                    ) : (
                      <span className="text-[10px] text-muted-foreground">—</span>
                    )}
                  </div>

                  <div className="col-span-1 flex justify-end items-center gap-1">
                    <Button variant="ghost" size="icon" className="h-7 w-7"
                      data-testid={`button-invoice-${order.id}`}
                      title="View Invoice"
                      onClick={() => setInvoiceOrder(order)}>
                      <FileText className="h-3.5 w-3.5 text-primary" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-7 w-7"
                      data-testid={`button-edit-${order.id}`}
                      onClick={() => setEditOrder(order)}>
                      <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-7 w-7"
                      data-testid={`button-delete-${order.id}`}
                      onClick={() => setOrderToDelete(order)}>
                      <Trash2 className="h-3.5 w-3.5 text-destructive" />
                    </Button>
                  </div>
                </div>
              );
            })
          )}

          <Pagination page={page} total={filtered.length} pageSize={PAGE_SIZE} onChange={setPage} />
        </div>
      </div>

      <CreateResellForm
        open={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        accessories={accessories}
        ppfs={ppfs}
        buyers={[]}
      />

      <EditResellDialog
        key={editOrder?.id ?? "edit-closed"}
        order={editOrder}
        onClose={() => setEditOrder(null)}
      />

      <ResellInvoiceDialog
        order={invoiceOrder}
        onClose={() => setInvoiceOrder(null)}
      />

      <ConfirmActionDialog
        open={!!orderToDelete}
        onOpenChange={(open) => !open && setOrderToDelete(null)}
        title="Delete resell entry?"
        description="Are you sure you want to delete this resell entry?"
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
