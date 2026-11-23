import { calculateGstAmounts } from "./gst";

type BusinessName = "Auto Gamma" | "AGNX";

type QuotationSource = {
  services?: any[];
  ppfs?: any[];
  accessories?: any[];
  paintingDenting?: any[];
  complimentaryItems?: any[];
  laborCharge?: number;
  laborBusiness?: BusinessName;
  discount?: number;
  autoGammaDiscount?: number;
  agnxDiscount?: number;
  gst?: number;
  gstMode?: "inclusive" | "exclusive";
  vehicleType?: string;
};

type BusinessAssignments = Record<string, string | undefined>;

export function buildQuotationDocuments(
  source: QuotationSource,
  assignments: BusinessAssignments = {},
): Array<{
  business: BusinessName;
  items: any[];
  subtotal: number;
  discount: number;
  laborCharge: number;
  gstPercentage: number;
  gstMode: "inclusive" | "exclusive";
  gstAmount: number;
  totalAmount: number;
}> {
  const services = source.services || [];
  const ppfs = source.ppfs || [];
  const accessories = source.accessories || [];
  const panels = source.paintingDenting || [];
  const complimentary = source.complimentaryItems || [];
  const businessFor = (kind: string, index: number, fallback?: BusinessName): BusinessName => {
    const assigned = assignments[`${kind}-${index}`];
    if (assigned === "Auto Gamma" || assigned === "AGNX") return assigned;
    return fallback || "Auto Gamma";
  };

  const businesses = new Set<BusinessName>();
  services.forEach((item, index) => businesses.add(businessFor("service", index, item.business)));
  ppfs.forEach((item, index) => businesses.add(businessFor("ppf", index, item.business)));
  accessories.forEach((item, index) => businesses.add(businessFor("accessory", index, item.business)));
  panels.forEach((item, index) => businesses.add(businessFor("paintingDenting", index, item.business)));
  complimentary.forEach((item, index) => businesses.add(businessFor("complimentary", index, item.business)));
  if (Number(source.laborCharge) > 0) businesses.add(source.laborBusiness || "Auto Gamma");
  if (businesses.size === 0) businesses.add("Auto Gamma");

  const workBusinessCount = new Set<BusinessName>();
  services.forEach((item, index) => workBusinessCount.add(businessFor("service", index, item.business)));
  ppfs.forEach((item, index) => workBusinessCount.add(businessFor("ppf", index, item.business)));
  accessories.forEach((item, index) => workBusinessCount.add(businessFor("accessory", index, item.business)));
  panels.forEach((item, index) => workBusinessCount.add(businessFor("paintingDenting", index, item.business)));

  const documents = Array.from(businesses).map((business) => {
    const items: any[] = [];
    let laborCharge = 0;
    services.forEach((item, index) => {
      if (businessFor("service", index, item.business) === business) {
        items.push({
          name: item.name,
          price: Number(item.price) || 0,
          quantity: 1,
          type: "Service",
          warranty: item.warranty || undefined,
          technician: item.technician,
          hsnCode: item.hsnCode || "",
        });
      }
    });
    panels.forEach((item, index) => {
      if (businessFor("paintingDenting", index, item.business) === business) {
        items.push({
          name: `Painting & Denting - ${item.panel} (${item.workType})`,
          price: Number(item.price) || 0,
          quantity: 1,
          type: "Service",
        });
      }
    });
    ppfs.forEach((item, index) => {
      if (businessFor("ppf", index, item.business) === business) {
        const isFree = Boolean(item.wearAndTearFree);
        items.push({
          name: isFree ? `${item.name} — FREE PPF Wear-and-Tear Service` : item.name,
          price: isFree ? 0 : Number(item.price) || 0,
          quantity: 1,
          type: "PPF",
          wearAndTearFree: isFree,
          warranty: item.warranty,
          vehicleType: source.vehicleType || undefined,
          rollUsed: Number(item.rollUsed) || 0,
          technician: item.technician,
          category: item.ppfId || item.id,
          hsnCode: item.hsnCode || "",
        });
      }
    });
    accessories.forEach((item, index) => {
      if (businessFor("accessory", index, item.business) === business) {
        items.push({
          name: item.name,
          price: Number(item.price) || 0,
          quantity: Number(item.quantity) || 1,
          type: "Accessory",
          category: item.category || "",
          hsnCode: item.hsnCode || "",
        });
      }
    });
    complimentary.forEach((item, index) => {
      if (businessFor("complimentary", index, item.business) === business) {
        items.push({ name: item.name, price: 0, quantity: 1, type: "Complimentary" });
      }
    });
    if (source.laborBusiness === business && Number(source.laborCharge) > 0) {
      laborCharge = Number(source.laborCharge);
      items.push({ name: "Labor Charge", price: laborCharge, quantity: 1, type: "Labor" });
    }

    const subtotal = items.reduce(
      (sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 1),
      0,
    );
    const assignedDiscount =
      business === "Auto Gamma"
        ? Number(source.autoGammaDiscount) || (workBusinessCount.size === 1 ? Number(source.discount) || 0 : 0)
        : Number(source.agnxDiscount) || (workBusinessCount.size === 1 ? Number(source.discount) || 0 : 0);
    const discount = Math.min(subtotal, Math.max(0, assignedDiscount));
    const gstPercentage = business === "Auto Gamma" ? Number(source.gst) || 0 : 0;
    const gstMode = business === "Auto Gamma" ? source.gstMode || "exclusive" : "exclusive";
    const gst = calculateGstAmounts(Math.max(0, subtotal - discount), gstPercentage, gstMode);

    return {
      business,
      items,
      subtotal,
      discount,
      laborCharge,
      gstPercentage,
      gstMode,
      gstAmount: business === "Auto Gamma" ? gst.gstAmount : 0,
      totalAmount: Math.max(0, Math.round(gst.totalAmount)),
    };
  }).filter((document) => document.items.length > 0);

  return documents;
}
