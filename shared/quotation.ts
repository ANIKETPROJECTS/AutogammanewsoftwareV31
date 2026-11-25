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

export function reconstructLegacyQuotationSourceData(quotation: {
  customerName?: string;
  phoneNumber?: string;
  emailAddress?: string;
  customerGstNumber?: string;
  vehicleMake?: string;
  vehicleModel?: string;
  vehicleYear?: string;
  licensePlate?: string;
  vehicleType?: string;
  date?: string;
  documents?: Array<{
    business: BusinessName;
    items?: any[];
    discount?: number;
    laborCharge?: number;
    gstPercentage?: number;
    gstMode?: "inclusive" | "exclusive";
  }>;
}) {
  const services: any[] = [];
  const ppfs: any[] = [];
  const accessories: any[] = [];
  const paintingDenting: any[] = [];
  const complimentaryItems: any[] = [];
  const businessAssignments: BusinessAssignments = {};
  let laborCharge = 0;
  let laborBusiness: BusinessName = "Auto Gamma";

  for (const document of quotation.documents || []) {
    for (const item of document.items || []) {
      const itemType = String(item.type || "").toLowerCase();
      const name = String(item.name || "");
      const price = Number(item.price) || 0;

      if (itemType === "labor") {
        laborCharge += price * (Number(item.quantity) || 1);
        laborBusiness = document.business;
      } else if (itemType === "ppf") {
        const rollMatches = Array.from(
          name.matchAll(/(?:Quantity:\s*)?([\d.]+)\s*sqft\s*\(from\s+([^)]+)\)/gi),
          (match) => ({
            rollId: "",
            rollName: String(match[2] || "").trim(),
            rollUsed: Number(match[1]) || 0,
          }),
        ).filter((roll) => roll.rollName && roll.rollUsed > 0);
        const rollUsed = Number(item.rollUsed) || rollMatches.reduce((sum, roll) => sum + roll.rollUsed, 0);
        const ppfId = String(item.category || "");
        const ppfIndex = ppfs.length;
        ppfs.push({
          id: ppfId || `legacy-ppf-${ppfIndex}`,
          ppfId,
          name: name.replace(/\s*[—-]\s*FREE PPF Wear-and-Tear Service\s*$/i, ""),
          price,
          standardPrice: price,
          business: document.business,
          warranty: item.warranty || "",
          technician: item.technician,
          hsnCode: item.hsnCode || "",
          wearAndTearFree: Boolean(item.wearAndTearFree),
          rollUsed,
          rollId: rollMatches.length === 1 ? "" : undefined,
          rollsUsed: rollMatches.length
            ? rollMatches
            : rollUsed > 0 ? [{ rollId: "", rollName: "Roll needs selection", rollUsed }] : [],
          legacyRollSelectionRequired: true,
        });
        businessAssignments[`ppf-${ppfIndex}`] = document.business;
      } else if (itemType === "accessory") {
        const index = accessories.length;
        accessories.push({
          id: String(item.category || name || `legacy-accessory-${index}`),
          name,
          price,
          quantity: Number(item.quantity) || 1,
          category: item.category || "",
          hsnCode: item.hsnCode || "",
          business: document.business,
        });
        businessAssignments[`accessory-${index}`] = document.business;
      } else if (itemType === "complimentary") {
        const index = complimentaryItems.length;
        complimentaryItems.push({
          id: name || `legacy-complimentary-${index}`,
          name,
          business: document.business,
        });
        businessAssignments[`complimentary-${index}`] = document.business;
      } else if (itemType === "service") {
        const panelMatch = name.match(/^Painting & Denting - (.+?) \(([^()]*)\)$/i);
        if (panelMatch) {
          const index = paintingDenting.length;
          paintingDenting.push({
            panel: panelMatch[1],
            workType: panelMatch[2],
            price,
            business: document.business,
          });
          businessAssignments[`paintingDenting-${index}`] = document.business;
        } else {
          const index = services.length;
          services.push({
            id: name || `legacy-service-${index}`,
            name,
            price,
            warranty: item.warranty || "",
            technician: item.technician,
            hsnCode: item.hsnCode || "",
            business: document.business,
          });
          businessAssignments[`service-${index}`] = document.business;
        }
      }
    }
    laborCharge = Math.max(laborCharge, Number(document.laborCharge) || 0);
    if (Number(document.laborCharge) > 0) laborBusiness = document.business;
  }

  const autoGammaDiscount = (quotation.documents || [])
    .filter((document) => document.business === "Auto Gamma")
    .reduce((sum, document) => sum + (Number(document.discount) || 0), 0);
  const agnxDiscount = (quotation.documents || [])
    .filter((document) => document.business === "AGNX")
    .reduce((sum, document) => sum + (Number(document.discount) || 0), 0);
  const gstDocument = (quotation.documents || []).find((document) => document.business === "Auto Gamma");
  const customerGstNumber = quotation.customerGstNumber || "";
  const discountBusiness = autoGammaDiscount > 0 && agnxDiscount > 0
    ? "Split"
    : agnxDiscount > 0 ? "AGNX" : "Auto Gamma";

  return {
    customerName: quotation.customerName || "",
    phoneNumber: quotation.phoneNumber || "",
    emailAddress: quotation.emailAddress || "",
    customerGstNumber,
    hasGst: Boolean(customerGstNumber),
    gstNumber: customerGstNumber,
    referralSource: "",
    referrerName: "",
    referrerPhone: "",
    make: quotation.vehicleMake || "",
    model: quotation.vehicleModel || "",
    year: quotation.vehicleYear || "",
    licensePlate: quotation.licensePlate || "",
    vehicleType: quotation.vehicleType || "",
    services,
    ppfs,
    accessories,
    paintingDenting,
    complimentaryItems,
    laborCharge,
    laborBusiness,
    discount: autoGammaDiscount + agnxDiscount,
    autoGammaDiscount,
    agnxDiscount,
    discountBusiness,
    discountSplit: { autoGamma: autoGammaDiscount, agnx: agnxDiscount },
    gst: Number(gstDocument?.gstPercentage) || 0,
    gstMode: gstDocument?.gstMode || "exclusive",
    serviceNotes: "",
    date: quotation.date || new Date().toISOString().slice(0, 10),
    businessAssignments,
    freePpfWearAndTear: ppfs.some((item) => item.wearAndTearFree),
    reconstructedFromDocuments: true,
  };
}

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
