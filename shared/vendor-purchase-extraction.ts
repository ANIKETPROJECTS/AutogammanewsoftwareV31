import { z } from "zod";

const receivedDateSchema = z.string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
  })
  .nullable();

const commonFields = {
  receivedDate: receivedDateSchema,
  documentNumber: z.string().trim().nullable(),
  documentDate: z.string().trim().nullable(),
  gstType: z.enum(["none", "external", "internal"]).nullable(),
  gstRate: z.number().finite().nonnegative().nullable(),
  documentTaxableBase: z.number().finite().nonnegative().nullable(),
  documentTaxTotal: z.number().finite().nonnegative().nullable(),
  documentGrandTotal: z.number().finite().nonnegative().nullable(),
};

const ppfItemSchema = z.object({
  name: z.string().trim().nullable(),
  rollName: z.string().trim().nullable(),
  rollCount: z.number().int().min(1).max(100).nullable(),
  hsnCode: z.string().trim().nullable(),
  quantity: z.number().finite().nonnegative().nullable(),
  netWeightKg: z.number().finite().nonnegative().nullable(),
  unitCost: z.number().finite().nonnegative().nullable(),
  purchaseCostReference: z.number().finite().nonnegative().nullable(),
});

const accessoryItemSchema = z.object({
  name: z.string().trim().nullable(),
  categoryName: z.string().trim().nullable(),
  hsnCode: z.string().trim().nullable(),
  quantity: z.number().finite().nonnegative().nullable(),
  unit: z.enum(["sqft", "pcs", "roll", "ltr", "kg", "set", "box"]).nullable(),
  purchaseUnitCost: z.number().finite().nonnegative().nullable(),
});

export const ppfPurchaseExtractionSchema = z.object({
  itemType: z.literal("PPF"),
  ...commonFields,
  items: z.array(ppfItemSchema).max(100),
});

export const accessoryPurchaseExtractionSchema = z.object({
  itemType: z.literal("Accessory"),
  ...commonFields,
  items: z.array(accessoryItemSchema).max(100),
});

export const vendorPurchaseExtractionSchemas = {
  PPF: ppfPurchaseExtractionSchema,
  Accessory: accessoryPurchaseExtractionSchema,
};

export type PpfPurchaseExtraction = z.infer<typeof ppfPurchaseExtractionSchema>;
export type AccessoryPurchaseExtraction = z.infer<typeof accessoryPurchaseExtractionSchema>;
export type VendorPurchaseExtraction = PpfPurchaseExtraction | AccessoryPurchaseExtraction;

export type VendorPurchaseExtractionUsage = {
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
  estimatedCostInr: number | null;
};

export type VendorPurchaseExtractionResponse = VendorPurchaseExtraction & {
  usage: VendorPurchaseExtractionUsage;
};
