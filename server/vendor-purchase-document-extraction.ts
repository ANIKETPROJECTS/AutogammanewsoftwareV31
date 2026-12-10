import {
  vendorPurchaseExtractionSchema,
  type VendorPurchaseExtraction,
} from "@shared/vendor-purchase-extraction";

const OPENAI_MODEL = "gpt-6.1-sol";
const OPENAI_RESPONSES_URL = "https://api.openai.com/v1/responses";

const nullableText = { type: ["string", "null"] };
const nullableNumber = { type: ["number", "null"] };

const extractionJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: [
    "documentType",
    "receivedDate",
    "documentNumber",
    "documentDate",
    "gstType",
    "gstRate",
    "items",
  ],
  properties: {
    documentType: { type: "string", enum: ["ppf", "accessory", "unknown"] },
    receivedDate: nullableText,
    documentNumber: nullableText,
    documentDate: nullableText,
    gstType: { type: ["string", "null"], enum: ["none", "external", "internal", null] },
    gstRate: nullableNumber,
    items: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "name",
          "categoryName",
          "rollName",
          "hsnCode",
          "quantity",
          "unit",
          "cost",
          "purchaseCostReference",
        ],
        properties: {
          name: nullableText,
          categoryName: nullableText,
          rollName: nullableText,
          hsnCode: nullableText,
          quantity: nullableNumber,
          unit: {
            type: ["string", "null"],
            enum: ["sqft", "pcs", "roll", "ltr", "kg", "set", "box", null],
          },
          cost: nullableNumber,
          purchaseCostReference: nullableNumber,
        },
      },
    },
  },
} as const;

const instructions = `Read this supplier invoice or packing list and extract purchase-form values.
The user selected purchase type: {type}. Classify the document as "ppf", "accessory", or "unknown".
Return only clear values visible in the document. Use null when absent, unclear, or not applicable. Never guess.
Return only line items matching the selected purchase type.
Normalize dates to YYYY-MM-DD for receivedDate only when the document explicitly states a delivery/received date.
Keep documentDate in the printed format. Preserve HSN codes as strings.
Normalize units to sqft, pcs, roll, ltr, kg, set, or box.
For PPF, quantity is received film stock in sqft; cost is the supplier amount billed for that roll (the form's per-roll Unit Cost); purchaseCostReference is only the separately printed reference cost if present.
For Accessories, quantity and unit are the received amount; cost is supplier cost per selected unit (derive from the line total only when quantity and line total are both explicit).
Never return a customer sale price. Do not infer or create payment status, payment method, or payment records.
GST type is "external" only when tax is added on top, "internal" only when tax is included, "none" only when the document clearly has no GST, otherwise null. gstRate is the total GST percentage (for example CGST 9% plus SGST 9% is 18%).`;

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

  const prompt = instructions.replace("{type}", itemType);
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
            {
              type: "input_file",
              filename,
              file_data: `data:${mimeType};base64,${file.toString("base64")}`,
            },
          ],
        }],
        text: {
          format: {
            type: "json_schema",
            name: "vendor_purchase_extraction",
            strict: true,
            schema: extractionJsonSchema,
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

  const parsed = vendorPurchaseExtractionSchema.safeParse(output);
  if (!parsed.success) {
    throw new PurchaseDocumentExtractionError("OpenAI returned data that did not match the purchase form.", 502);
  }
  return parsed.data;
}
