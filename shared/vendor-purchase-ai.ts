import { z } from "zod";

export const purchaseDocumentTypeSchema = z.enum(["PPF", "Accessory"]);
export type PurchaseDocumentType = z.infer<typeof purchaseDocumentTypeSchema>;

const nullableAmount = z.number().finite().nonnegative().nullable();

export const vendorPurchaseAiItemSchema = z.object({
  catalogName: z.string().nullable(),
  hsnCode: z.string().nullable(),
  rollName: z.string().nullable(),
  quantity: nullableAmount,
  quantityUnit: z.string().nullable(),
  unitCost: nullableAmount,
  unitCostUnit: z.string().nullable(),
  lineTotal: nullableAmount,
  confidence: z.enum(["high", "medium", "low"]),
}).strict();

export const vendorPurchaseAiResponseSchema = z.object({
  items: z.array(vendorPurchaseAiItemSchema).max(100),
  receivedDate: z.string().nullable(),
  gstType: z.enum(["none", "external", "internal", "unknown"]),
  gstPercent: z.number().finite().min(0).max(56).nullable(),
}).strict();

export type VendorPurchaseAiResponse = z.infer<typeof vendorPurchaseAiResponseSchema>;

export type PurchaseDocumentItem = {
  itemType: PurchaseDocumentType;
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
  sellCost: number;
  sellingPrice: number;
  extractionConfidence: "matched" | "suggested" | "manual";
};

export type PurchaseDocumentDraft = {
  items: PurchaseDocumentItem[];
  receivedDate: string;
  gstType: "none" | "external" | "internal" | "unknown";
  gstPercent: string;
};
