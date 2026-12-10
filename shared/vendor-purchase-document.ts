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
  gstType: "none" | "external" | "internal";
  gstPercent: string;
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

function extractReceivedDate(text: string, packingList: boolean): string {
  if (!packingList) return "";
  const label = /(?:packing\s*list|delivery\s*challan)[^\n]{0,100}/i;
  const line = text.split(/\r?\n/).find((entry) => label.test(entry) && /\d{1,2}[./-]\d{1,2}[./-]\d{2,4}/.test(entry));
  return line ? parseDate(line) : "";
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
    const afterUnit = line.slice(line.indexOf(directSqft[0]) + directSqft[0].length);
    const values = numbersFrom(afterUnit);
    const totalCost = values.length >= 2
      ? values[1]
      : /₹|\brs\.?\b|amount|value/i.test(afterUnit) ? values[0] || 0 : 0;
    return {
      quantity: Number(directSqft[1].replace(/,/g, "")),
      totalCost,
    };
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
  selectedType: "PPF" | "Accessory",
): PurchaseDocumentDraft {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const packingList = /\bpacking\s*list\b|\bdelivery\s*challan\b/i.test(text);
  const items: PurchaseDocumentItem[] = [];
  const seen = new Set<string>();

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const context = [lines[index - 1], line, lines[index + 1]].filter(Boolean).join(" ");
    const ppfMatch = selectedType === "PPF" ? matchCatalogName(line, catalog.ppfNames) : null;
    const accessoryMatch = selectedType === "Accessory"
      ? matchCatalogName(line, catalog.accessories.map((item) => item.name))
      : null;
    const itemType = selectedType;
    const name = selectedType === "PPF" ? ppfMatch?.name || "" : accessoryMatch?.name || "";
    const matchedAccessory = accessoryMatch
      ? catalog.accessories.find((item) => item.name === accessoryMatch.name)
      : undefined;
    const categoryName = matchedAccessory?.category || "";
    const accessorySellCost = Number(matchedAccessory?.sellCost) || 0;
    const score = ppfMatch?.score || accessoryMatch?.score || 0;

    const ppfDetails = selectedType === "PPF"
      ? extractPpfQuantityAndCost(line, text)
      : { quantity: 0, totalCost: 0 };
    const accessoryDetails = selectedType === "Accessory"
      ? extractAccessoryQuantityAndCost(line)
      : { quantity: 0, unit: "pcs", unitCost: 0 };
    const quantity = selectedType === "PPF" ? ppfDetails.quantity : accessoryDetails.quantity;
    const hasItemRowData = quantity > 0 || Boolean(name && numbersFrom(line).length >= 3);
    // Ignore document headers, addresses, phone numbers, and the other OCR
    // noise unless the line contains a quantity that belongs in this form.
    if (!hasItemRowData) continue;

    const rollName = extractRollName(line, packingList);
    const key = `${itemType}:${normalize(name)}:${normalize(rollName || line)}`;
    if (seen.has(key)) continue;

    const hsnCode = nearbyHsn(lines, index, context);
    const unitPrice = itemType === "PPF" ? ppfDetails.totalCost : 0;
    const purchaseCost = itemType === "Accessory" ? accessoryDetails.unitCost : ppfDetails.totalCost;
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
      ocrConfidence: score >= 0.95 ? "matched" : name ? "suggested" : "manual",
    });
    seen.add(key);
  }

  const gst = extractGst(text);
  return {
    items,
    receivedDate: extractReceivedDate(text, packingList),
    gstType: gst.gstType,
    gstPercent: gst.gstPercent,
  };
}
