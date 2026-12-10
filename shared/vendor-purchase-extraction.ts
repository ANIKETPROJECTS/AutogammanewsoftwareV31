import { z } from "zod";

const extractedPurchaseItemSchema = z.object({
  name: z.string().trim().nullable(),
  categoryName: z.string().trim().nullable(),
  rollName: z.string().trim().nullable(),
  hsnCode: z.string().trim().nullable(),
  quantity: z.number().finite().nonnegative().nullable(),
  unit: z.enum(["sqft", "pcs", "roll", "ltr", "kg", "set", "box"]).nullable(),
  cost: z.number().finite().nonnegative().nullable(),
  purchaseCostReference: z.number().finite().nonnegative().nullable(),
});

export const vendorPurchaseExtractionSchema = z.object({
  documentType: z.enum(["ppf", "accessory", "unknown"]),
  receivedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  documentNumber: z.string().trim().nullable(),
  documentDate: z.string().trim().nullable(),
  gstType: z.enum(["none", "external", "internal"]).nullable(),
  gstRate: z.number().finite().nonnegative().nullable(),
  items: z.array(extractedPurchaseItemSchema).max(100),
});

export type VendorPurchaseExtraction = z.infer<typeof vendorPurchaseExtractionSchema>;
