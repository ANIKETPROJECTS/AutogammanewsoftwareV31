export type PurchaseDocumentCatalog = {
  ppfNames: string[];
  accessories: Array<{ name: string; category: string; sellCost?: number }>;
  categories: string[];
};

export type PurchaseDocumentItem = {
  itemType: "PPF" | "Accessory";
  categoryName: string;
  name: string;
  rollName: string;
  ppfPricing: any[];
  hsnCode: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  supplierCostBasis: "unitPrice" | "purchaseCost";
  purchaseCost: number;
  purchaseCostReference?: number;
  sellCost: number;
  sellingPrice: number;
  ocrNewProduct?: boolean;
  ocrNewCategory?: boolean;
  ocrConfidence: "matched" | "suggested" | "manual";
};

export type PurchaseDocumentDraft = {
  items: PurchaseDocumentItem[];
  receivedDate: string;
  invoiceDate: string;
  invoiceNumber: string;
  gstType: "none" | "external" | "internal";
  gstPercent: string;
  text: string;
  pagesProcessed: number;
};

function normalize(value: string): string {
  return value.toLowerCase()
    .replace(/\b(ppe|pfp|pff)\b/g, "ppf")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function numbersFrom(value: string): number[] {
  return Array.from(value.matchAll(/(?:₹\s*)?(\d[\d,]*(?:\.\d+)?)/g))
    .map((match) => Number(match[1].replace(/,/g, "")))
    .filter(Number.isFinite);
}

function parseDate(value: string): string {
  const match = value.match(/\b(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})\b/);
  if (!match) return "";
  const [, dayText, monthText, yearText] = match;
  const year = yearText.length === 2 ? Number(`20${yearText}`) : Number(yearText);
  const day = Number(dayText);
  const month = Number(monthText);
  if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return "";
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function extractDocumentDate(text: string, packingList: boolean): { invoiceDate: string; receivedDate: string } {
  const label = packingList
    ? /(?:packing\s*list|delivery\s*challan)[^\n]{0,100}/i
    : /(?:invoice\s*(?:no|number|date|dt)?|date\s*of\s*invoice)[^\n]{0,100}/i;
  const line = text.split(/\r?\n/).find((entry) => label.test(entry) && /\d{1,2}[./-]\d{1,2}[./-]\d{2,4}/.test(entry));
  const date = line ? parseDate(line) : "";
  return { invoiceDate: packingList ? "" : date, receivedDate: packingList ? date : "" };
}

function matchCatalogName(line: string, names: string[]): { name: string; score: number } | null {
  const normalizedLine = normalize(line);
  let best: { name: string; score: number } | null = null;
  for (const name of names) {
    const normalizedName = normalize(name);
    if (!normalizedName) continue;
    if (normalizedLine.includes(normalizedName)) return { name, score: 1 };
    const tokens = normalizedName.split(" ").filter((token) => token.length > 2);
    if (!tokens.length) continue;
    const hits = tokens.filter((token) => normalizedLine.includes(token)).length;
    const score = hits / tokens.length;
    if (score >= 0.6 && (!best || score > best.score)) best = { name, score };
  }
  return best;
}

function nearbyHsn(lines: string[], index: number, itemText: string): string {
  const candidates = [itemText, lines[index - 1] || "", lines[index - 2] || ""].join(" ");
  const labelled = candidates.match(/(?:hsn(?:\s*code)?\s*[:#-]?\s*)(\d{4,8})/i);
  return labelled?.[1] || "";
}

function extractPpfQuantityAndCost(line: string, fullText: string): { quantity: number; totalCost: number } {
  const squareMetres = line.match(/\b(?:m2|m²|sqm|sq\.?\s*m)\s+([\d,.]+)/i);
  if (squareMetres) {
    const quantityInSquareMetres = Number(squareMetres[1].replace(/,/g, ""));
    const convertedQuantity = quantityInSquareMetres * 10.7639104167;
    const nearestWholeSqft = Math.round(convertedQuantity);
    const quantity = Math.abs(convertedQuantity - nearestWholeSqft) <= 0.05
      ? nearestWholeSqft
      : convertedQuantity;
    const afterUnit = line.slice(line.indexOf(squareMetres[0]) + squareMetres[0].length);
    const values = numbersFrom(afterUnit);
    const rate = values.find((value) => value > 0 && value < 100000);
    const printedLineTotal = values[1];
    return {
      quantity: Math.round(quantity * 100) / 100,
      totalCost: printedLineTotal > 0
        ? printedLineTotal
        : rate ? Math.round(quantityInSquareMetres * rate * 100) / 100 : 0,
    };
  }

  const directSqft = line.match(/([\d,.]+)\s*(?:sq\.?\s*ft|sqft|sft)\b/i);
  if (directSqft) {
    return { quantity: Number(directSqft[1].replace(/,/g, "")), totalCost: 0 };
  }

  // Packing-list tables may show the sqft unit only in the column heading.
  if (/\bsqfts?\b|\bsq\.?\s*ft\b/i.test(fullText)) {
    const productStart = Math.max(0, normalize(line).indexOf("ppf"));
    const rowValues = numbersFrom(line.slice(productStart));
    if (rowValues.length >= 4) {
      const quantity = rowValues[rowValues.length - 2];
      if (quantity >= 1 && quantity <= 5000) return { quantity, totalCost: 0 };
    }
  }
  return { quantity: 0, totalCost: 0 };
}

function extractAccessoryQuantityAndCost(line: string): { quantity: number; unit: string; unitCost: number } {
  const withUnit = line.match(/\b([\d,.]+)\s*(pcs?|nos?|sets?|box(?:es)?|ltr|kg)\s+₹?\s*([\d,.]+)\s+₹?\s*([\d,.]+)/i);
  if (!withUnit) return { quantity: 0, unit: "pcs", unitCost: 0 };
  const sourceUnit = withUnit[2].toLowerCase();
  return {
    quantity: Number(withUnit[1].replace(/,/g, "")),
    unit: sourceUnit.startsWith("pc") || sourceUnit.startsWith("no") ? "pcs" : sourceUnit.startsWith("box") ? "box" : sourceUnit.startsWith("set") ? "set" : sourceUnit,
    unitCost: Number(withUnit[3].replace(/,/g, "")),
  };
}

function extractGst(text: string): { gstType: "none" | "external" | "internal"; gstPercent: string } {
  if (!/\b(?:cgst|sgst|igst)\b/i.test(text)) return { gstType: "none", gstPercent: "" };
  const rates = Array.from(text.matchAll(/\b(?:cgst|sgst|igst)\b[^\n\d]{0,15}(\d+(?:\.\d+)?)\s*%/gi))
    .map((match) => Number(match[1]))
    .filter((rate) => rate > 0 && rate <= 28);
  const rate = rates.length >= 2 ? rates[0] + rates[1] : rates[0] || 0;
  return { gstType: "external", gstPercent: rate ? String(rate) : "" };
}

function extractRollName(line: string, packingList: boolean): string {
  if (!packingList) return "";
  const code = line.match(/\b(?=[A-Z0-9]{7,}\b)(?=[A-Z0-9]*[A-Z])(?=[A-Z0-9]*\d)[A-Z0-9]+\b/i)?.[0];
  return code || "";
}

export function parsePurchaseDocumentText(
  text: string,
  catalog: PurchaseDocumentCatalog,
): PurchaseDocumentDraft {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const packingList = /\bpacking\s*list\b|\bdelivery\s*challan\b/i.test(text);
  const items: PurchaseDocumentItem[] = [];
  const seen = new Set<string>();

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const context = [lines[index - 1], line, lines[index + 1]].filter(Boolean).join(" ");
    const ppfMatch = matchCatalogName(line, catalog.ppfNames);
    const accessoryMatch = matchCatalogName(line, catalog.accessories.map((item) => item.name));
    let itemType: "PPF" | "Accessory" | null = null;
    let name = "";
    let categoryName = "";
    let score = 0;
    let accessorySellCost = 0;
    let isNewAccessory = false;
    let isNewPpf = false;

    if (ppfMatch && (!accessoryMatch || ppfMatch.score >= accessoryMatch.score)) {
      itemType = "PPF";
      name = ppfMatch.name;
      score = ppfMatch.score;
    } else if (accessoryMatch) {
      const accessory = catalog.accessories.find((item) => item.name === accessoryMatch.name);
      itemType = "Accessory";
      name = accessoryMatch.name;
      categoryName = accessory?.category || "";
      accessorySellCost = Number(accessory?.sellCost) || 0;
      score = accessoryMatch.score;
    } else if (/\bpaint protection film\b|\bppf\b|\broll\b|\b3919\d{0,4}\b/i.test(line)) {
      itemType = "PPF";
      const description = line.match(/(?:garware|nippon|ppf|film)[\w\s-]{2,50}/i)?.[0]?.trim();
      name = description ? description.replace(/\s+/g, " ").slice(0, 48) : "";
      isNewPpf = Boolean(name);
      score = 0.45;
    } else if (/\b(?:mat|seat|camera|speaker|lamp|light|visor|spoiler|cover|audio|carplay|accessory|vehicle part)\b/i.test(line)) {
      const hsn = line.match(/\b(\d{4,8})\b/)?.[1] || "";
      if (hsn && !/^3919/.test(hsn)) {
        const description = line.split(/\bhsn(?:\s*code)?\b/i)[0]
          .replace(/\b(?:item|description|goods|product|of|the|and)\b/gi, " ")
          .replace(/\b\d[\d,]*(?:\.\d+)?\b/g, " ")
          .replace(/\s+/g, " ")
          .trim();
        if (description.length >= 4) {
          itemType = "Accessory";
          name = description.slice(-48);
          isNewAccessory = true;
          score = 0.45;
        }
      }
    }

    if (!itemType || !name) continue;
    const rollName = extractRollName(line, packingList);
    const key = `${itemType}:${normalize(name)}:${normalize(rollName || line)}`;
    if (seen.has(key)) continue;

    const hsnCode = nearbyHsn(lines, index, context);
    const ppfDetails = itemType === "PPF"
      ? extractPpfQuantityAndCost(line, text)
      : { quantity: 0, totalCost: 0 };
    const accessoryDetails = itemType === "Accessory"
      ? extractAccessoryQuantityAndCost(line)
      : { quantity: 0, unit: "pcs", unitCost: 0 };
    const quantity = itemType === "PPF"
      ? ppfDetails.quantity
      : accessoryDetails.quantity;
    const unitPrice = itemType === "PPF" ? ppfDetails.totalCost : 0;
    const purchaseCost = itemType === "Accessory" ? accessoryDetails.unitCost : 0;
    items.push({
      itemType,
      categoryName,
      name,
      rollName,
      ppfPricing: [],
      hsnCode,
      quantity,
      unit: itemType === "PPF" ? "sqft" : accessoryDetails.unit,
      unitPrice,
      supplierCostBasis: itemType === "PPF" ? "unitPrice" : "purchaseCost",
      purchaseCost,
      sellCost: accessorySellCost,
      sellingPrice: accessorySellCost,
      ...(itemType === "PPF" && isNewPpf ? { ocrNewProduct: true } : {}),
      ...(itemType === "Accessory" && (isNewAccessory || !categoryName) ? {
        ocrNewProduct: isNewAccessory || undefined,
        ocrNewCategory: !categoryName || undefined,
      } : {}),
      ocrConfidence: score >= 0.95 ? "matched" : quantity > 0 ? "suggested" : "manual",
    });
    seen.add(key);
  }

  const invoiceNumber = text.match(/(?:invoice|tax\s*invoice)\s*(?:no\.?|number|#)\s*[:#-]?\s*([A-Z0-9/-]{4,30})/i)?.[1] || "";
  const { invoiceDate, receivedDate } = extractDocumentDate(text, packingList);
  const gst = extractGst(text);
  return {
    items,
    receivedDate,
    invoiceDate,
    invoiceNumber,
    gstType: gst.gstType,
    gstPercent: gst.gstPercent,
    text,
    pagesProcessed: 0,
  };
}
