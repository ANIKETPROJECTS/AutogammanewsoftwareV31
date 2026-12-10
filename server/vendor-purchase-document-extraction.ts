import {
  vendorPurchaseExtractionSchemas,
  type PpfPurchaseExtraction,
  type VendorPurchaseExtractionResponse,
  type VendorPurchaseExtractionUsage,
  type VendorPurchaseExtraction,
} from "@shared/vendor-purchase-extraction";

const OPENAI_MODEL = "gpt-6.1-sol";
const OPENAI_RESPONSES_URL = "https://api.openai.com/v1/responses";
const OPENAI_PRICING_USD_PER_MILLION = {
  input: 2,
  cachedInput: 0.1,
  output: 10,
} as const;
// OpenAI pricing is USD-denominated. Use RBI's USD/INR reference rate (₹92.554 per USD, 2026-12-11) for an estimate.
const USD_TO_INR = 92.554;

const nullableText = { type: ["string", "null"] };
const nullableNumber = { type: ["number", "null"] };

function getExtractionJsonSchema(itemType: "PPF" | "Accessory") {
  const itemProperties = itemType === "PPF"
    ? {
        n: nullableText,
        rl: nullableText,
        rc: { type: ["integer", "null"], minimum: 1, maximum: 100 },
        h: nullableText,
        q: nullableNumber,
        w: nullableNumber,
        c: nullableNumber,
        ref: nullableNumber,
      }
    : {
        n: nullableText,
        cat: nullableText,
        h: nullableText,
        q: nullableNumber,
        u: {
          type: ["string", "null"],
          enum: ["sqft", "pcs", "roll", "ltr", "kg", "set", "box", null],
        },
        c: nullableNumber,
      };
  const itemRequired = Object.keys(itemProperties);

  return {
    type: "object",
    additionalProperties: false,
    required: [
      "rd", "no", "dd", "g", "r", "tb", "tx", "tt", "i",
    ],
    properties: {
      rd: nullableText,
      no: nullableText,
      dd: nullableText,
      g: { type: ["string", "null"], enum: ["none", "external", "internal", null] },
      r: nullableNumber,
      tb: nullableNumber,
      tx: nullableNumber,
      tt: nullableNumber,
      i: {
        type: "array",
        maxItems: 100,
        items: {
          type: "object",
          additionalProperties: false,
          required: itemRequired,
          properties: itemProperties,
        },
      },
    },
  } as const;
}

function getInstructions(itemType: "PPF" | "Accessory") {
  const itemRules = itemType === "PPF"
    ? `Items (PPF form): n=printed brand/product; rl=printed roll/batch ID; rc=roll count (1 for a packing-list row with its own roll number); h=HSN; q=Stock (sqft): prefer QTY SQ.FTS, ignore PRODUCT WISE SUMMARY, convert sqm×10.7639; counts are not area; w=Net Wt (kg) printed for this detail row, not price or stock; c=aggregate supplier cost from Taxable Value/Total Value, else clear Rate×Qty (never a per-sqm rate alone); ref=separately printed reference Purchase Cost. With rc>1, return aggregate q/w/c; server splits per roll. c fills Unit Cost and affects totals; ref fills Purchase Cost and is reference-only. Never interchange them.`
    : `Items (Accessory form): n=Item & Description; cat=category only if explicit; h=HSN/SAC; q=Qty; u=unit (NO/NOS/PCS→pcs; allowed: sqft, pcs, roll, ltr, kg, set, box); c=Purchase Cost per selected unit from Rate, else clear Amount÷Qty. Amount is line total. Never extract Sell Cost; preserve the app's Master price.`;

  return `Read this supplier invoice/packing list once for the ${itemType} purchase form; type is fixed. Map table columns, read every page, include detail rows only, and use null rather than guess.
Output compact JSON keys (the server maps them to the form's full field names): rd=received date (only explicit delivery date, YYYY-MM-DD); no=document number; dd=document date as printed; g=GST mode; r=total GST rate; tb=printed taxable base; tx=printed total tax (CGST+SGST or IGST, evidence only); tt=printed grand total; i=item rows.
GST form: none=no GST; external=entered item subtotal is pre-GST and form adds tax; internal=entered subtotal already includes tax and form keeps the bill total unchanged. If printed totals are clear, compare item subtotal (Accessory Σ(q×c); PPF Σc) with tt and tb. If Σ+tax≈tt and Σ≈tt, choose internal; if Σ+tax≈tt and Σ≈tb, choose external. Allow ₹2 rounding; tax columns alone do not mean external. Set g=null if incomplete, ambiguous, or inconsistent; derive r from tx÷tb only if printed rates are unclear. Use none only when clearly GST-free.
${itemRules}
Return JSON only. Never infer payment status, method, or records.`;
}

function normalizeCompactOutput(output: unknown, itemType: "PPF" | "Accessory"): unknown {
  if (!output || typeof output !== "object" || Array.isArray(output)) return output;
  const compact = output as Record<string, unknown>;
  const items = Array.isArray(compact.i)
    ? compact.i.map((value) => {
        if (!value || typeof value !== "object" || Array.isArray(value)) return value;
        const item = value as Record<string, unknown>;
        return itemType === "PPF"
          ? {
              name: item.n,
              rollName: item.rl,
              rollCount: item.rc,
              hsnCode: item.h,
              quantity: item.q,
              netWeightKg: item.w,
              unitCost: item.c,
              purchaseCostReference: item.ref,
            }
          : {
              name: item.n,
              categoryName: item.cat,
              hsnCode: item.h,
              quantity: item.q,
              unit: item.u,
              purchaseUnitCost: item.c,
            };
      })
    : compact.i;
  return {
    itemType,
    receivedDate: compact.rd,
    documentNumber: compact.no,
    documentDate: compact.dd,
    gstType: compact.g,
    gstRate: compact.r,
    documentTaxableBase: compact.tb,
    documentTaxTotal: compact.tx,
    documentGrandTotal: compact.tt,
    items,
  };
}

export class PurchaseDocumentExtractionError extends Error {
  constructor(
    message: string,
    readonly status: number = 502,
  ) {
    super(message);
    this.name = "PurchaseDocumentExtractionError";
  }
}

function getResponseText(response: any): string | null {
  if (typeof response?.output_text === "string") return response.output_text;
  const text = response?.output
    ?.flatMap((item: any) => item?.content || [])
    ?.find((item: any) => item?.type === "output_text")?.text;
  return typeof text === "string" ? text : null;
}

function getUsageSummary(rawUsage: unknown): VendorPurchaseExtractionUsage {
  const usage = rawUsage && typeof rawUsage === "object"
    ? rawUsage as Record<string, any>
    : {};
  const tokenCount = (value: unknown): number | null =>
    typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : null;
  const inputTokens = tokenCount(usage.input_tokens);
  const outputTokens = tokenCount(usage.output_tokens);
  const totalTokens = tokenCount(usage.total_tokens) ??
    (inputTokens !== null && outputTokens !== null ? inputTokens + outputTokens : null);
  const cachedInputTokens = Math.min(
    inputTokens ?? 0,
    tokenCount(usage.input_tokens_details?.cached_tokens) ?? 0,
  );

  if (inputTokens === null || outputTokens === null) {
    return { inputTokens, outputTokens, totalTokens, estimatedCostInr: null };
  }

  const uncachedInputTokens = inputTokens - cachedInputTokens;
  const costUsd = (
    uncachedInputTokens * OPENAI_PRICING_USD_PER_MILLION.input +
    cachedInputTokens * OPENAI_PRICING_USD_PER_MILLION.cachedInput +
    outputTokens * OPENAI_PRICING_USD_PER_MILLION.output
  ) / 1_000_000;
  const estimatedCostInr = Math.round((costUsd * USD_TO_INR + Number.EPSILON) * 100) / 100;
  return { inputTokens, outputTokens, totalTokens, estimatedCostInr };
}

function divideAmount(value: number | null, divisor: number, decimals: number): number | null {
  if (value === null) return null;
  const factor = 10 ** decimals;
  return Math.round((value / divisor + Number.EPSILON) * factor) / factor;
}

function getExtractedItemSubtotal(extraction: VendorPurchaseExtraction): number | null {
  if (extraction.itemType === "Accessory") {
    if (extraction.items.length === 0) return null;
    if (extraction.items.some((item) => item.quantity === null || item.purchaseUnitCost === null)) return null;
    return extraction.items.reduce(
      (total, item) => total + (item.quantity || 0) * (item.purchaseUnitCost || 0),
      0,
    );
  }
  if (extraction.items.length === 0) return null;
  if (extraction.items.some((item) => item.unitCost === null)) return null;
  return extraction.items.reduce((total, item) => total + (item.unitCost || 0), 0);
}

function amountsMatch(left: number, right: number): boolean {
  return Math.abs(left - right) <= 2;
}

function getDocumentGstRate(extraction: VendorPurchaseExtraction): number | null {
  if (extraction.gstRate !== null) return extraction.gstRate;
  const { documentTaxableBase, documentTaxTotal } = extraction;
  if (documentTaxableBase === null || documentTaxableBase <= 0 || documentTaxTotal === null) return null;
  const rate = Math.round((documentTaxTotal / documentTaxableBase) * 10_000) / 100;
  return rate > 0 && rate <= 100 ? rate : null;
}

function reconcileGstType(extraction: VendorPurchaseExtraction): VendorPurchaseExtraction {
  const { documentTaxableBase, documentTaxTotal, documentGrandTotal } = extraction;
  if (documentTaxableBase === null || documentTaxTotal === null || documentGrandTotal === null) {
    return extraction;
  }
  if (
    documentTaxTotal <= 0 ||
    !amountsMatch(documentTaxableBase + documentTaxTotal, documentGrandTotal)
  ) {
    return { ...extraction, gstType: null };
  }

  const itemSubtotal = getExtractedItemSubtotal(extraction);
  if (itemSubtotal === null) return { ...extraction, gstType: null };
  const gstRate = getDocumentGstRate(extraction);

  const subtotalMatchesGrandTotal = amountsMatch(itemSubtotal, documentGrandTotal);
  const subtotalMatchesTaxableBase = amountsMatch(itemSubtotal, documentTaxableBase);
  if (subtotalMatchesGrandTotal && !subtotalMatchesTaxableBase) {
    return { ...extraction, gstType: "internal", gstRate };
  }
  if (subtotalMatchesTaxableBase && !subtotalMatchesGrandTotal) {
    return { ...extraction, gstType: "external", gstRate };
  }
  return { ...extraction, gstType: null };
}

function splitPpfInvoiceRows(extraction: PpfPurchaseExtraction): PpfPurchaseExtraction {
  const items = extraction.items.flatMap((item) => {
    if (item.rollCount === null) {
      return [{
        ...item,
        rollCount: 1,
        ...(item.rollName
          ? {}
          : {
              quantity: null,
              netWeightKg: null,
              unitCost: null,
              purchaseCostReference: null,
            }),
      }];
    }
    const rollCount = item.rollCount;
    if (rollCount === 1) return [{ ...item, rollCount: 1 }];
    return Array.from({ length: rollCount }, () => ({
      ...item,
      rollName: null,
      rollCount: 1,
      quantity: divideAmount(item.quantity, rollCount, 3),
      netWeightKg: divideAmount(item.netWeightKg, rollCount, 3),
      unitCost: divideAmount(item.unitCost, rollCount, 2),
      purchaseCostReference: divideAmount(item.purchaseCostReference, rollCount, 2),
    }));
  });
  if (items.length > 100) {
    throw new PurchaseDocumentExtractionError(
      "This document contains more than 100 PPF rolls. Split it into smaller uploads.",
      413,
    );
  }
  return { ...extraction, items };
}

export async function extractVendorPurchaseDocument(
  file: Buffer,
  mimeType: "application/pdf" | "image/jpeg" | "image/png",
  filename: string,
  itemType: "PPF" | "Accessory",
): Promise<VendorPurchaseExtractionResponse> {
  const apiKey = String(process.env.OPENAI_API_KEY || "").trim();
  if (!apiKey) {
    throw new PurchaseDocumentExtractionError(
      "OpenAI extraction is not configured. Add OPENAI_API_KEY as a Replit Secret.",
      503,
    );
  }

  const prompt = getInstructions(itemType);
  const dataUrl = `data:${mimeType};base64,${file.toString("base64")}`;
  let response: Response;
  try {
    response = await fetch(OPENAI_RESPONSES_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: OPENAI_MODEL,
        input: [{
          role: "user",
          content: [
            { type: "input_text", text: prompt },
            mimeType === "application/pdf"
              ? { type: "input_file", filename, file_data: dataUrl }
              : { type: "input_image", image_url: dataUrl, detail: "high" },
          ],
        }],
        text: {
          format: {
            type: "json_schema",
            name: "vendor_purchase_extraction",
            strict: true,
            schema: getExtractionJsonSchema(itemType),
          },
        },
      }),
      signal: AbortSignal.timeout(90_000),
    });
  } catch (error: any) {
    if (error?.name === "TimeoutError" || error?.name === "AbortError") {
      throw new PurchaseDocumentExtractionError("Document extraction timed out. Try again.", 504);
    }
    throw new PurchaseDocumentExtractionError("Could not connect to OpenAI. Try again.", 502);
  }

  if (!response.ok) {
    const providerError = await response.json().catch(() => null);
    console.error("[vendor-purchase-extraction] OpenAI request rejected:", {
      status: response.status,
      code: providerError?.error?.code || null,
      type: providerError?.error?.type || null,
      param: providerError?.error?.param || null,
    });
    if (response.status === 401) {
      throw new PurchaseDocumentExtractionError("OpenAI rejected the configured API key.", 502);
    }
    if (response.status === 429) {
      throw new PurchaseDocumentExtractionError("OpenAI is busy or the API quota is unavailable. Try again later.", 503);
    }
    throw new PurchaseDocumentExtractionError("OpenAI could not read this file. Try a clearer image or PDF.", 502);
  }

  const body = await response.json().catch(() => null);
  const usage = getUsageSummary(body?.usage);
  const outputText = getResponseText(body);
  if (!outputText) {
    throw new PurchaseDocumentExtractionError("OpenAI returned no extracted data. Try another file.", 502);
  }

  let output: unknown;
  try {
    output = JSON.parse(outputText);
  } catch {
    throw new PurchaseDocumentExtractionError("OpenAI returned unreadable extraction data. Try again.", 502);
  }
  output = normalizeCompactOutput(output, itemType);

  if (itemType === "PPF") {
    const parsed = vendorPurchaseExtractionSchemas.PPF.safeParse(output);
    if (!parsed.success) {
      throw new PurchaseDocumentExtractionError("OpenAI returned data that did not match the purchase form.", 502);
    }
    return {
      ...splitPpfInvoiceRows(reconcileGstType(parsed.data) as PpfPurchaseExtraction),
      usage,
    };
  }
  const parsed = vendorPurchaseExtractionSchemas.Accessory.safeParse(output);
  if (!parsed.success) {
    throw new PurchaseDocumentExtractionError("OpenAI returned data that did not match the purchase form.", 502);
  }
  return { ...reconcileGstType(parsed.data), usage };
}
