import { calculateInvoice, type GstMode, type InvoiceCalculationItem } from "./gst";

export type BusinessInvoicePricingItem = InvoiceCalculationItem & {
  business?: string | null;
};

export type BusinessInvoicePricingInput = {
  items: BusinessInvoicePricingItem[];
  laborCharge?: number;
  laborBusiness?: string | null;
  discount?: number;
  autoGammaDiscount?: number;
  agnxDiscount?: number;
  gstRate?: number;
  gstMode?: GstMode | string;
};

export function calculateBusinessInvoicePricing(input: BusinessInvoicePricingInput) {
  const businessFor = (item: BusinessInvoicePricingItem) => item.business || "Auto Gamma";
  const itemBusinesses = new Set(
    input.items
      .filter((item) => item.type !== "Complimentary")
      .map(businessFor),
  );
  const businesses = new Set(input.items.map(businessFor));
  const laborCharge = Math.max(0, Number(input.laborCharge) || 0);
  const laborBusiness = input.laborBusiness || "Auto Gamma";
  if (laborCharge > 0) businesses.add(laborBusiness);

  const totalDiscount = Math.max(0, Number(input.discount) || 0);
  return Array.from(businesses).map((business) => {
    const items = input.items
      .filter((item) => businessFor(item) === business)
      .map((item) => ({
        ...item,
        price: Number(item.price) || 0,
        quantity: Number(item.quantity) || 1,
      }));
    const businessLabor = business === laborBusiness ? laborCharge : 0;
    if (businessLabor > 0) {
      items.push({ price: businessLabor, quantity: 1, type: "Labor" });
    }

    const isSingleBusinessItemSet = itemBusinesses.size === 1;
    const discount = business === "Auto Gamma"
      ? (Number(input.autoGammaDiscount) || (isSingleBusinessItemSet ? totalDiscount : 0))
      : (Number(input.agnxDiscount) || (isSingleBusinessItemSet ? totalDiscount : 0));
    const gstRate = business === "Auto Gamma" ? Math.max(0, Number(input.gstRate) || 0) : 0;
    const gstMode = business === "Auto Gamma" ? input.gstMode || "exclusive" : "exclusive";
    const calculation = calculateInvoice({
      items,
      discount,
      gstRate,
      gstMode,
    });

    return {
      business,
      laborCharge: businessLabor,
      discount: calculation.summary.discountAmount,
      gstRate,
      gstMode,
      calculation,
      invoiceTotal: calculation.grandTotal,
    };
  });
}
