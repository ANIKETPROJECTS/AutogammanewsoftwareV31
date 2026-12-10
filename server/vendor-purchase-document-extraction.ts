import {
  vendorPurchaseExtractionSchemas,
  type PpfPurchaseExtraction,
  type VendorPurchaseExtraction,
} from "@shared/vendor-purchase-extraction";

const OPENAI_MODEL = "gpt-6.1-sol";
const OPENAI_RESPONSES_URL = "https://api.openai.com/v1/responses";

const nullableText = { type: ["string", "null"] };
const nullableNumber = { type: ["number", "null"] };

function getExtractionJsonSchema(itemType: "PPF" | "Accessory") {
  const itemProperties = itemType === "PPF"
    ? {
        name: nullableText,
        rollName: nullableText,
        rollCount: { type: ["integer", "null"], minimum: 1, maximum: 100 },
        hsnCode: nullableText,
        quantity: nullableNumber,
        unitCost: nullableNumber,
        purchaseCostReference: nullableNumber,
      }
    : {
        name: nullableText,
        categoryName: nullableText,
        hsnCode: nullableText,
        quantity: nullableNumber,
        unit: {
          type: ["string", "null"],
          enum: ["sqft", "pcs", "roll", "ltr", "kg", "set", "box", null],
        },
        purchaseUnitCost: nullableNumber,
      };
  const itemRequired = Object.keys(itemProperties);

  return {
    type: "object",
    additionalProperties: false,
    required: ["itemType", "receivedDate", "documentNumber", "documentDate", "gstType", "gstRate", "items"],
    properties: {
      itemType: { type: "string", enum: [itemType] },
      receivedDate: nullableText,
      documentNumber: nullableText,
      documentDate: nullableText,
      gstType: { type: ["string", "null"], enum: ["none", "external", "internal", null] },
      gstRate: nullableNumber,
      items: {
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
  const itemInstructions = itemType === "PPF"
    ? `Extract PPF film line items only. For each row, return:
- name: PPF brand/product as printed.
- rollName: roll or batch identifier, if printed.
- rollCount: number of rolls explicitly represented by this detail row; use 1 for a packing-list row with its own roll number.
- hsnCode: HSN string, if printed.
- quantity: aggregate received film AREA for this invoice detail row in sqft. In Garware packing lists, use each detail row's ROLL NO, PRODUCT, and QTY SQ.FTS columns; prefer QTY SQ.FTS over QTY SQ.MTR. Ignore PRODUCT WISE SUMMARY and total rows. If only square metres are given, convert using 1 sqm = 10.7639 sqft. Never treat a roll/box/piece count as sqft; if no area is printed, use null.
- unitCost: aggregate taxable amount for this invoice detail row. In PPF invoices, map Description of Goods/Product Type to name, HSN CODE to HSN, and Taxable Value/Total Value to the line amount. If the line amount is absent but Rate and Quantity are clear, multiply Rate by Quantity. Do not use a per-sqm Rate by itself as the roll cost. Use null if the amount is unclear.
- For a packing list, each detail row with its own roll number is one roll. For an invoice row with an explicit Boxes/roll count greater than 1, return the aggregate quantity and aggregate amount once, and set rollCount to that count. The server will split it into one form row per roll. If count or aggregation is unclear, use rollCount 1 only for a clearly single roll; otherwise null.
- purchaseCostReference: separately printed reference purchase cost only; otherwise null.`
    : `Extract accessory line items only. For each row, return:
- name: accessory product as printed.
- categoryName: only if the document clearly identifies its category; otherwise null.
- hsnCode: HSN string, if printed.
- quantity and unit: received amount and its unit, normalized to sqft, pcs, roll, ltr, kg, set, or box. Normalize NO/NOS/PCS to pcs.
- purchaseUnitCost: supplier cost per selected unit. In accessory tax invoices, map Item & Description to name, HSN/SAC to HSN, Qty and Unit to quantity/unit, and Rate to per-unit purchase cost. Prefer Rate over Amount when both are printed; Amount is the line total, not the unit cost. Use an explicit line total divided by an explicit quantity only when Rate is absent and both values are clear.
Never return customer Sell Cost; the existing Master sale price remains authoritative.`;

  return `Read this supplier invoice or packing list once and fill the selected purchase form.
The selected type is ${itemType}. Treat this selection as authoritative; do not classify the document or return another purchase type.
First identify the table headings, then map values by their column headings rather than by nearby text. Inspect all pages and detail rows. Return only item rows for the selected type; exclude totals and summaries.
Return only values clearly supported by the document. Use null when absent or unclear; never guess.
${itemInstructions}
Use receivedDate only for an explicitly printed delivery/received date, in YYYY-MM-DD format. Keep documentDate in the printed format.
Map GST % and amounts from the tax columns. Use external when the form's taxable base has GST added on top, internal when printed prices already include GST, none only when the document clearly has no GST, otherwise null. gstRate is the total rate; CGST 9% plus SGST 9% is 18%.
Never infer payment status, payment method, or payment records.`;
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

function divideAmount(value: number | null, divisor: number, decimals: number): number | null {
  if (value === null) return null;
  const factor = 10 ** decimals;
  return Math.round((value / divisor + Number.EPSILON) * factor) / factor;
}

function splitPpfInvoiceRows(extraction: PpfPurchaseExtraction): PpfPurchaseExtraction {
  const items = extraction.items.flatMap((item) => {
    if (item.rollCount === null) {
      return [{
        ...item,
        rollCount: 1,
        ...(item.rollName
          ? {}
          : { quantity: null, unitCost: null, purchaseCostReference: null }),
      }];
    }
    const rollCount = item.rollCount;
    if (rollCount === 1) return [{ ...item, rollCount: 1 }];
    return Array.from({ length: rollCount }, () => ({
      ...item,
      rollName: null,
      rollCount: 1,
      quantity: divideAmount(item.quantity, rollCount, 3),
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
): Promise<VendorPurchaseExtraction> {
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

  if (itemType === "PPF") {
    const parsed = vendorPurchaseExtractionSchemas.PPF.safeParse(output);
    if (!parsed.success) {
      throw new PurchaseDocumentExtractionError("OpenAI returned data that did not match the purchase form.", 502);
    }
    return splitPpfInvoiceRows(parsed.data);
  }
  const parsed = vendorPurchaseExtractionSchemas.Accessory.safeParse(output);
  if (!parsed.success) {
    throw new PurchaseDocumentExtractionError("OpenAI returned data that did not match the purchase form.", 502);
  }
  return parsed.data;
}
