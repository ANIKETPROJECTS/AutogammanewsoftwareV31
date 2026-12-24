import type { Express } from "express";
import express from "express";
import { createServer, type Server } from "http";
import {
  storage,
  PPFMasterModel,
  AccessoryMasterModel,
  ResellOrderModel,
  ExpenseModel,
  InvoiceModel,
  JobCardModel,
  TechnicianSalaryRecordModel,
  VendorPurchaseModel,
  WhatsAppInquiryModel,
  AiravataIntegrationEventModel,
} from "./storage";
import { api } from "@shared/routes";
import { z } from "zod";
import crypto from "node:crypto";
import {
  insertJobCardSchema,
  insertTicketSchema,
  insertWhatsAppInquirySchema,
  insertExpenseSchema,
  paymentEntrySchema,
  insertQuotationSchema,
  whatsappInquirySchema,
  purchaseItemSchema,
  isAccessoryOnlyJobCard,
  resellOrderSchema,
  type ResellOrder,
} from "@shared/schema";
import session from "express-session";
import { connectDB } from "./db";
import mongoose from "mongoose";
import cookieParser from "cookie-parser";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInvoicePdf } from "./invoice-pdf";
import { purchaseItemsNeedMasterSync } from "@shared/vendor-purchase-cost";
import { getResellStockChanges, type ResellStockChange } from "@shared/resell-inventory";
import { planInvoiceFinancialYearMigration } from "@shared/invoice-numbering";
import { UPI_GPAY_PAYMENT_METHOD } from "@shared/payment-methods";
import { extractVendorPurchaseDocument, PurchaseDocumentExtractionError } from "./vendor-purchase-document-extraction";
import {
  getItemSellCost,
  getVendorItemPurchaseCost,
} from "@shared/vendor-purchase-pricing";
import { buildMonthlyTechnicianPpfWork } from "./technician-ppf-work";
import { reportWhatsAppSendToLiveChat, getLiveChatReportingStatus } from "./whatsapp-live-chat";
import { saveLiveChatReportStatus, loadLiveChatReportStatus } from "./whatsapp-live-chat-status";
import {
  getQuotationWhatsAppFirstName,
  isQuotationWhatsAppTemplateBody,
  QUOTATION_WHATSAPP_TEMPLATE_BODY,
  QUOTATION_WHATSAPP_TEMPLATE_NAME,
} from "./quotation-whatsapp";
import {
  AiravataInboxError,
  getAiravataConversations,
  getAiravataConversationCounts,
  getAiravataOpenInquiries,
  getAiravataConversationMessages,
  sendAiravataTextMessage,
} from "./airavata-whatsapp-inbox";

const BUILT_IN_HSN_CODES = [
  { code: "998713", description: "PPF Installation / Ceramic Coating / Car Detailing / Paint Correction / Denting & Painting" },
  { code: "998538", description: "Car Wash / Cleaning / Interior Cleaning" },
  { code: "3919",   description: "PPF Film (Supply / Sale)" },
  { code: "3824",   description: "Ceramic Coating Liquid" },
  { code: "3405",   description: "Car Polish / Rubbing Compound" },
  { code: "3402",   description: "Car Shampoo" },
  { code: "6307",   description: "Microfiber Cloth" },
  { code: "9603",   description: "Detailing Brush" },
  { code: "87089900", description: "Seat Covers / Car Mats / Steering Cover / Body Kit / Roof Rails / Door Visor / Spoiler" },
  { code: "94049099", description: "Car Neck Cushion" },
  { code: "85198100", description: "Car Audio System / Music System" },
  { code: "852859",  description: "Android CarPlay System" },
  { code: "852580",  description: "Dash Camera" },
  { code: "8708",    description: "General Motor Vehicle Parts" },
  { code: "851810",  description: "Speaker / Subwoofer / Amplifier" },
  { code: "85122020", description: "LED Headlights / Fog Lamps / LED Light Bar" },
  { code: "94054090", description: "Ambient Light" },
  { code: "33030090", description: "Perfumes / Fragrance / Car Perfume" },
];

const execFileAsync = promisify(execFile);

function getErrorDiagnostics(error: any) {
  const cause = error?.cause;
  return {
    name: error?.name,
    message: error?.message || String(error),
    causeName: cause?.name,
    causeCode: cause?.code,
    causeMessage: cause?.message,
  };
}

class ResellRequestError extends Error {
  constructor(message: string, readonly status: number = 400) {
    super(message);
    this.name = "ResellRequestError";
  }
}

function validateResellSale(order: ResellOrder) {
  if (!order.buyerName.trim()) throw new ResellRequestError("Buyer name is required");
  if (!order.date) throw new ResellRequestError("Date is required");
  if (order.totalAmount <= 0) throw new ResellRequestError("Sale amount must be greater than 0");
  if (order.itemType === "Accessory") {
    if (!order.accessoryId) throw new ResellRequestError("Please select an accessory");
    if (!Number.isInteger(order.quantity) || order.quantity <= 0) {
      throw new ResellRequestError("Accessory quantity must be a positive whole number");
    }
  } else {
    if (!order.ppfBrandId || !order.ppfRollId) throw new ResellRequestError("Please select a PPF brand and roll");
    if (!Number.isFinite(order.sqft) || order.sqft <= 0) throw new ResellRequestError("PPF quantity must be greater than 0");
  }
}

/**
 * Applies a positive quantity as stock to deduct, and a negative quantity as stock to return.
 * Conditional MongoDB updates prevent two simultaneous sales from overselling the same stock.
 */
async function changeResellInventory(change: ResellStockChange) {
  if (!change.quantityToDeduct) return;
  const returningStock = change.quantityToDeduct < 0;
  const amount = Math.abs(change.quantityToDeduct);
  if (!change.inventoryId) throw new ResellRequestError("The sale is missing its inventory reference", 409);

  if (change.itemType === "Accessory") {
    const filter: Record<string, any> = { _id: change.inventoryId };
    if (!returningStock) filter.quantity = { $gte: amount };
    const updated = await AccessoryMasterModel.findOneAndUpdate(
      filter,
      { $inc: { quantity: returningStock ? amount : -amount } },
      { new: true },
    );
    if (updated) return;
    const accessory = change.inventoryId
      ? await AccessoryMasterModel.findById(change.inventoryId).select("quantity")
      : null;
    if (!accessory) throw new ResellRequestError("Accessory inventory item was not found", 404);
    throw new ResellRequestError(`Insufficient stock. Available: ${accessory.quantity} pcs`);
  }

  const filter: Record<string, any> = {
    _id: change.inventoryId,
    rolls: { $elemMatch: { _id: change.rollId, ...(returningStock ? {} : { stock: { $gte: amount } }) } },
  };
  const updated = await PPFMasterModel.findOneAndUpdate(
    filter,
    { $inc: { "rolls.$.stock": returningStock ? amount : -amount } },
    { new: true },
  );
  if (updated) return;

  const ppf = change.inventoryId ? await PPFMasterModel.findById(change.inventoryId).select("rolls") : null;
  if (!ppf) throw new ResellRequestError("PPF brand was not found", 404);
  const roll = (ppf.rolls as any[]).find(candidate => String(candidate._id || candidate.id) === change.rollId);
  if (!roll) throw new ResellRequestError("PPF roll was not found", 404);
  throw new ResellRequestError(`Insufficient stock. Available: ${roll.stock} sqft`);
}

async function rollbackResellStockChanges(changes: ResellStockChange[]) {
  for (const change of [...changes].reverse()) {
    await changeResellInventory({ ...change, quantityToDeduct: -change.quantityToDeduct });
  }
}

async function applyResellStockChanges(changes: ResellStockChange[]) {
  const applied: ResellStockChange[] = [];
  try {
    for (const change of changes) {
      await changeResellInventory(change);
      applied.push(change);
    }
    return applied;
  } catch (error) {
    try {
      await rollbackResellStockChanges(applied);
    } catch (rollbackError) {
      console.error("Failed to roll back a partial resell inventory update", rollbackError);
      throw new ResellRequestError("Inventory could not be safely updated. Please contact an administrator before retrying.", 500);
    }
    throw error;
  }
}

async function createSeedUserIfPossible(email: string, password: string): Promise<boolean> {
  try {
    await storage.createUser({ email, password });
    return true;
  } catch (error: any) {
    const isNullMobileNumberConflict =
      error?.code === 11000 &&
      error?.keyPattern?.mobileNumber === 1 &&
      error?.keyValue?.mobileNumber == null;
    if (!isNullMobileNumberConflict) throw error;

    console.warn(
      `[startup] Skipping seed account ${email}: the users collection has a unique mobileNumber index that conflicts with accounts without a mobile number.`,
    );
    return false;
  }
}

async function readGeneratedInvoicePdf(filePath: string): Promise<Buffer> {
  const deadline = Date.now() + 5_000;
  let lastError: Error | undefined;

  while (Date.now() <= deadline) {
    try {
      const pdf = await readFile(filePath);
      const hasPdfHeader = pdf.subarray(0, 5).toString("ascii") === "%PDF-";
      const hasPdfFooter = pdf.subarray(-1024).toString("latin1").includes("%%EOF");
      if (pdf.length > 0 && hasPdfHeader && hasPdfFooter) return pdf;
      lastError = new Error("The Invoice Preview print engine returned an incomplete PDF.");
    } catch (error: any) {
      if (error?.code !== "ENOENT") throw error;
      lastError = error;
    }

    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  throw lastError || new Error("The Invoice Preview print engine did not create a PDF.");
}

async function createInvoicePdfFromPreview(
  invoice: any,
  documentType: "invoice" | "quotation" = "invoice",
): Promise<Buffer> {
  const tempDir = await mkdtemp(join(tmpdir(), `autogamma-${documentType}-`));
  const outputPath = join(tempDir, `${documentType}.pdf`);
  const encodedInvoice = Buffer.from(JSON.stringify(invoice), "utf8").toString("base64url");
  const port = Number(process.env.PORT || 5000);
  const previewUrl = `http://127.0.0.1:${port}/invoice-pdf?data=${encodedInvoice}&type=${documentType}`;
  const chromiumCandidates = Array.from(
    new Set(
      [
        process.env.CHROMIUM_PATH?.trim(),
        "/repl/tools/bin/chromium",
        "chromium",
        "chromium-browser",
        "google-chrome",
        "google-chrome-stable",
      ].filter((candidate): candidate is string => Boolean(candidate)),
    ),
  );

  try {
    const chromiumArgs = [
        "--headless",
        "--no-sandbox",
        "--disable-gpu",
        "--disable-dev-shm-usage",
        "--no-pdf-header-footer",
        `--user-data-dir=${join(tempDir, "chrome-profile")}`,
        "--run-all-compositor-stages-before-draw",
        "--virtual-time-budget=3000",
        `--print-to-pdf=${outputPath}`,
        previewUrl,
    ];
    let launched = false;
    let missingExecutable: string | undefined;
    for (const chromium of chromiumCandidates) {
      try {
        await execFileAsync(chromium, chromiumArgs, {
          timeout: 45_000,
          maxBuffer: 2 * 1024 * 1024,
        });
        launched = true;
        break;
      } catch (error: any) {
        if (error?.code !== "ENOENT") {
          throw error;
        }
        missingExecutable = chromium;
      }
    }
    if (!launched) {
      throw new Error(
        `No Chrome/Chromium executable was found. Tried ${chromiumCandidates.join(", ")}. Install Chrome/Chromium or set CHROMIUM_PATH. Last missing executable: ${missingExecutable || "none"}.`,
      );
    }

    return await readGeneratedInvoicePdf(outputPath);
  } catch (error: any) {
    try {
      const fallbackPdf = createInvoicePdf({ ...invoice, documentType });
      if (fallbackPdf.length === 0 || fallbackPdf.subarray(0, 5).toString("ascii") !== "%PDF-") {
        throw new Error("The server-side invoice renderer returned an invalid PDF.");
      }

      console.warn(
        `[WHATSAPP ${documentType.toUpperCase()}] Browser PDF export failed; using the server-side renderer.`,
        getErrorDiagnostics(error),
      );
      return fallbackPdf;
    } catch (fallbackError: any) {
      throw new Error(
          `${documentType} PDF generation failed: ${error?.message || error}; ` +
          `server-side PDF fallback failed: ${fallbackError?.message || fallbackError}`,
      );
    }
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}

const createJobCardPayloadSchema = insertJobCardSchema.extend({
  // insertJobCardSchema omits the generated date field, but new jobs must
  // preserve the date selected in the form for both the job card and invoices.
  date: z.string().min(1, "Job date is required"),
  isPaid: z.boolean().default(false),
  payments: z.array(paymentEntrySchema).default([]),
  perBusinessPayments: z
    .record(
      z.enum(["Auto Gamma", "AGNX"]),
      z.object({
        amount: z.coerce.number().min(0),
        method: z.string().min(1),
        date: z.string().min(1),
      }),
    )
    .optional(),
}).superRefine((jobCard, ctx) => {
  if (isAccessoryOnlyJobCard(jobCard)) return;

  if (!jobCard.make.trim()) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["make"], message: "Vehicle make is required." });
  }
  if (!jobCard.model.trim()) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["model"], message: "Vehicle model is required." });
  }
  if (!jobCard.licensePlate.trim()) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["licensePlate"], message: "License plate is required." });
  }
});

async function whatsappGraphRequest(path: string, init: RequestInit): Promise<Response> {
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  if (!accessToken) {
    throw new Error("WHATSAPP_ACCESS_TOKEN is not configured on this server.");
  }
  if (accessToken === "REPLACE_WITH_META_WHATSAPP_ACCESS_TOKEN") {
    throw new Error(
      "Replace WHATSAPP_ACCESS_TOKEN in ecosystem.config.cjs with the raw Meta access token before sending.",
    );
  }
  if (/[\r\n]/.test(accessToken)) {
    throw new Error(
      "WHATSAPP_ACCESS_TOKEN contains an embedded line break. Re-enter the token as one uninterrupted value in the PM2 environment.",
    );
  }
  if (!/^[\x21-\x7E]+$/.test(accessToken)) {
    throw new Error(
      "WHATSAPP_ACCESS_TOKEN contains whitespace or non-ASCII characters that are invalid in an Authorization header. Re-enter the token as a plain, uninterrupted value in the PM2 environment.",
    );
  }

  const headers = new Headers(init.headers);
  headers.set("authorization", `Bearer ${accessToken}`);
  try {
    const response = await fetch(`https://graph.facebook.com${path}`, { ...init, headers });
    try {
      await reportWhatsAppSendToLiveChat(path, init, response, {
        getTemplate: getApprovedLiveChatTemplate,
        saveStatus: saveLiveChatReportStatus,
      });
    } catch {
      // Never turn a successful customer send into a retry/resend due to reporting.
      console.warn("[WHATSAPP LIVE CHAT] Could not process the outgoing message report.");
    }
    return response;
  } catch (error: any) {
    console.error("[WHATSAPP GRAPH] Network request failed:", {
      method: init.method || "GET",
      path: path.split("?")[0],
      ...getErrorDiagnostics(error),
    });
    throw error;
  }
}

function whatsappErrorMessage(body: any, fallback: string): string {
  const error = body?.error;
  if (error?.code === 131047) {
    return "Meta rejected this message because the customer-service window is closed. Use an approved WhatsApp template for first-contact messages.";
  }
  if (error?.code === 131026) {
    return "Meta could not deliver this message. Confirm that the recipient number is registered on WhatsApp and has opted in.";
  }
  return error?.message || fallback;
}

function normalizeWhatsappRecipient(value: string): string {
  let recipient = String(value || "").replace(/\D/g, "");
  if (recipient.startsWith("0")) recipient = `91${recipient.slice(1)}`;
  if (recipient.length === 10) recipient = `91${recipient}`;
  return recipient;
}

async function sendInquiryTemplateMessage(customerName: string, phone: string) {
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!phoneNumberId) {
    return { status: "skipped" as const, reason: "WHATSAPP_PHONE_NUMBER_ID is not configured" };
  }

  const recipient = normalizeWhatsappRecipient(phone);
  if (!recipient || recipient.length < 10) {
    return { status: "skipped" as const, reason: "Customer phone number is invalid for WhatsApp" };
  }

  const response = await whatsappGraphRequest(
    `/v23.0/${encodeURIComponent(phoneNumberId)}/messages`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: recipient,
        type: "template",
        template: {
          name: "inquiry_message",
          language: { code: "en_US" },
          components: [
            {
              type: "body",
              parameters: [
                {
                  type: "text",
                  text: customerName,
                },
              ],
            },
          ],
        },
      }),
    },
  );
  const body = await response.json().catch(() => ({}));
  if (!response.ok || !body.messages?.[0]?.id) {
    throw new Error(whatsappErrorMessage(body, "WhatsApp rejected the inquiry template message."));
  }

  return {
    status: "sent" as const,
    messageId: body.messages[0].id as string,
  };
}

function getTodayInKolkata(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function secureTextEquals(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return leftBuffer.length === rightBuffer.length && crypto.timingSafeEqual(leftBuffer, rightBuffer);
}

function hasValidWhatsAppWebhookSignature(req: any): boolean {
  const appSecret = String(process.env.WHATSAPP_APP_SECRET || "").trim();
  const signature = String(req.get?.("x-hub-signature-256") || "");
  const rawBody = req.rawBody;
  if (!appSecret || !Buffer.isBuffer(rawBody) || !/^sha256=[a-f0-9]{64}$/i.test(signature)) {
    return false;
  }

  const received = Buffer.from(signature.slice("sha256=".length), "hex");
  const expected = crypto.createHmac("sha256", appSecret).update(rawBody).digest();
  return received.length === expected.length && crypto.timingSafeEqual(received, expected);
}

const liveChatTemplateCache = new Map<string, { components: any[]; expiresAt: number }>();

async function getApprovedLiveChatTemplate(name: string, language: string): Promise<any[]> {
  const cacheKey = `${name}:${language}`;
  const cached = liveChatTemplateCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.components;

  const businessAccountId = String(process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || "").trim();
  if (!businessAccountId) {
    throw new Error("WHATSAPP_BUSINESS_ACCOUNT_ID is not configured.");
  }

  const response = await whatsappGraphRequest(
    `/v23.0/${encodeURIComponent(businessAccountId)}/message_templates?name=${encodeURIComponent(name)}&fields=name,language,status,components`,
    { method: "GET", signal: AbortSignal.timeout(8000) },
  );
  const metadata = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error("Could not retrieve the approved WhatsApp template.");
  }

  const template = metadata?.data?.find(
    (item: any) =>
      item?.name === name &&
      item?.language === language &&
      item?.status === "APPROVED",
  );
  const text = template?.components?.find(
    (component: any) => String(component?.type || "").toUpperCase() === "BODY",
  )?.text;
  if (typeof text !== "string" || !text.trim()) {
    throw new Error("The approved WhatsApp template body is unavailable.");
  }

  liveChatTemplateCache.set(cacheKey, {
    components: template.components,
    expiresAt: Date.now() + 5 * 60_000,
  });
  return template.components;
}

async function sendPpfInspectionTemplateMessage(customerName: string, phone: string) {
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!phoneNumberId) {
    throw new Error("WHATSAPP_PHONE_NUMBER_ID is not configured.");
  }

  const recipient = normalizeWhatsappRecipient(phone);
  if (!recipient || recipient.length < 10 || recipient.length > 15) {
    throw new Error("Customer phone number is invalid for WhatsApp.");
  }

  const firstName = String(customerName || "").trim().split(/\s+/)[0] || "Customer";
      const response = await whatsappGraphRequest(
        `/v23.0/${encodeURIComponent(phoneNumberId)}/messages`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            messaging_product: "whatsapp",
            recipient_type: "individual",
            to: recipient,
            type: "template",
            template: {
              name: "inspection_ppf",
              language: { code: "en_US" },
              components: [
                {
                  type: "body",
                  parameters: [{ type: "text", text: firstName }],
                },
              ],
            },
          }),
        },
      );
      const metaResponseBody = await response.json().catch(() => ({}));
      if (!response.ok || !metaResponseBody.messages?.[0]?.id) {
        throw new Error(
          whatsappErrorMessage(
            metaResponseBody,
            "WhatsApp rejected the PPF inspection template message.",
          ),
        );
      }

      return {
        messageId: String(metaResponseBody.messages[0].id),
        phoneNumberId: String(phoneNumberId),
        recipientPhone: `+${recipient}`,
        sentAt: new Date().toISOString(),
        firstName,
      };
}

let ppfInspectionCycleRunning = false;
let ppfInspectionSchedulerStarted = false;

async function runPpfInspectionReminderCycle(): Promise<void> {
  if (ppfInspectionCycleRunning || mongoose.connection.readyState !== 1) return;
  ppfInspectionCycleRunning = true;
  try {
    const today = getTodayInKolkata();
    await storage.syncPpfInspectionReminders(today);
    await storage.markStalePpfInspectionReminders(
      new Date(Date.now() - 15 * 60 * 1000).toISOString(),
    );

    for (let sentThisCycle = 0; sentThisCycle < 25; sentThisCycle++) {
      const reminder = await storage.claimNextPpfInspectionReminder(today);
      if (!reminder) break;

      try {
        const result = await sendPpfInspectionTemplateMessage(
          reminder.customerName,
          reminder.customerPhone,
        );
        await storage.markPpfInspectionReminderSent(reminder.id, result.messageId);
      } catch (error: any) {
        const reason = error?.message || "WhatsApp rejected the PPF inspection template message.";
        await storage.markPpfInspectionReminderFailed(reminder.id, reason);
        console.error("[PPF INSPECTION] WhatsApp template send failed:", {
          reminderId: reminder.id,
          reason,
        });
      }
    }
  } catch (error: any) {
    console.error("[PPF INSPECTION] Reminder cycle failed:", error?.message || error);
  } finally {
    ppfInspectionCycleRunning = false;
  }
}

function startPpfInspectionReminderScheduler(): void {
  if (ppfInspectionSchedulerStarted) return;
  ppfInspectionSchedulerStarted = true;
  void runPpfInspectionReminderCycle();
  const timer = setInterval(() => void runPpfInspectionReminderCycle(), 60_000);
  timer.unref?.();
}

type InvoiceDocumentReference = {
  mediaId?: string;
  link?: string;
  filename: string;
};

type InvoiceTemplateComponent = {
  type: "header" | "body";
  parameters: Array<Record<string, unknown>>;
};

type DocumentTemplateTextValues = {
  positional: string[];
  named: Record<string, string>;
};

function createInvoiceDocumentParameter(document: InvoiceDocumentReference) {
  const documentValue: Record<string, string> = {
    filename: document.filename,
  };
  if (document.mediaId) {
    documentValue.id = document.mediaId;
  } else if (document.link) {
    documentValue.link = document.link;
  } else {
    throw new Error("Document media is not available for the WhatsApp template.");
  }

  return {
    type: "document",
    document: documentValue,
  };
}

async function getApprovedDocumentTemplateComponents(
  phoneNumberId: string,
  customerName: string,
  document: InvoiceDocumentReference,
  templateName: string,
  textValues: DocumentTemplateTextValues,
  expectedBody?: string,
): Promise<InvoiceTemplateComponent[] | undefined> {
  try {
    const businessAccountId = String(process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || "").trim();
    if (!businessAccountId) {
      if (expectedBody) {
        throw new Error("WhatsApp quotation template verification is unavailable. Configure WHATSAPP_BUSINESS_ACCOUNT_ID.");
      }
      console.warn(
        "[WHATSAPP DOCUMENT] WHATSAPP_BUSINESS_ACCOUNT_ID is not configured; using fallback template components.",
      );
      return undefined;
    }

    const phoneNumbersResponse = await whatsappGraphRequest(
      `/v23.0/${encodeURIComponent(businessAccountId)}/phone_numbers?fields=id`,
      { method: "GET" },
    );
    const phoneNumbersBody = await phoneNumbersResponse.json().catch(() => ({}));
    if (phoneNumbersResponse.ok && Array.isArray(phoneNumbersBody?.data)) {
      const phoneBelongsToWaba = phoneNumbersBody.data.some(
        (item: any) => String(item?.id || "") === phoneNumberId,
      );
      if (!phoneBelongsToWaba) {
        console.warn("[WHATSAPP DOCUMENT] Configured WABA does not contain the sending phone number.", {
          phoneNumberCount: phoneNumbersBody.data.length,
        });
        return undefined;
      }
    } else {
      console.warn("[WHATSAPP DOCUMENT] Could not validate the sending phone against the configured WABA:", {
        status: phoneNumbersResponse.status,
        errorCode: phoneNumbersBody?.error?.code,
        errorMessage: phoneNumbersBody?.error?.message,
      });
    }

    const templatesResponse = await whatsappGraphRequest(
      `/v23.0/${encodeURIComponent(businessAccountId)}/message_templates?name=${encodeURIComponent(templateName)}&fields=name,language,status,category,parameter_format,components`,
      { method: "GET" },
    );
    const templatesBody = await templatesResponse.json().catch(() => ({}));
    if (!templatesResponse.ok) {
      console.warn("[WHATSAPP DOCUMENT] Could not retrieve template metadata:", {
        templateName,
        status: templatesResponse.status,
        errorCode: templatesBody?.error?.code,
        errorMessage: templatesBody?.error?.message,
      });
      return undefined;
    }

    const template = templatesBody?.data?.find(
      (item: any) =>
        item?.name === templateName &&
        item?.language === "en_US" &&
        item?.status === "APPROVED",
    );
    if (!template) {
      if (expectedBody) {
        throw new Error(`The approved WhatsApp template "${templateName}" was not found in en_US.`);
      }
      console.warn("[WHATSAPP DOCUMENT] Approved en_US template was not found:", {
        templateName,
        returnedTemplates: Array.isArray(templatesBody?.data) ? templatesBody.data.length : 0,
        templateStatuses: Array.isArray(templatesBody?.data)
          ? templatesBody.data.map((item: any) => ({
              name: item?.name,
              language: item?.language,
              status: item?.status,
            }))
          : [],
      });
      return undefined;
    }

    const bodyText = (template.components || []).find(
      (component: any) => String(component?.type || "").toUpperCase() === "BODY",
    )?.text;
    if (expectedBody && !isQuotationWhatsAppTemplateBody(String(bodyText || ""))) {
      throw new Error(
        `The approved WhatsApp template "${templateName}" does not match the requested quotation message. Update and approve the exact quotation text in WhatsApp Manager.`,
      );
    }
    if (
      expectedBody &&
      !(template.components || []).some(
        (component: any) =>
          String(component?.type || "").toUpperCase() === "HEADER" &&
          String(component?.format || "").toUpperCase() === "DOCUMENT",
      )
    ) {
      throw new Error(
        `The approved WhatsApp template "${templateName}" must have a document header to attach the quotation PDF.`,
      );
    }

    const parameterFormat = String(template.parameter_format || "").toUpperCase();
    const variableComponents: InvoiceTemplateComponent[] = [];
    for (const component of template.components || []) {
      const type = String(component?.type || "").toUpperCase();
      const format = String(component?.format || "").toUpperCase();

      if (type === "HEADER" && format === "DOCUMENT") {
        variableComponents.push({
          type: "header",
          parameters: [createInvoiceDocumentParameter(document)],
        });
        continue;
      }

      if (!["BODY", "HEADER"].includes(type)) continue;
      const variableMatches = String(component?.text || "").match(/\{\{([^}]+)\}\}/g) || [];
      if (variableMatches.length === 0) continue;

      variableComponents.push({
        type: type.toLowerCase() as "body" | "header",
        parameters: variableMatches.map((match: string, index: number) => {
          const parameter: Record<string, unknown> = {
            type: "text",
          text: parameterFormat === "NAMED"
            ? textValues.named[match.slice(2, -2).trim().toLowerCase()] || customerName
            : textValues.positional[index] || customerName,
          };
          if (parameterFormat === "NAMED") {
            parameter.parameter_name = match.slice(2, -2).trim();
          }
          return parameter;
        }),
      });
    }

    console.log("[WHATSAPP DOCUMENT] Loaded template metadata:", {
      templateName,
      parameterFormat,
      category: template.category,
      components: variableComponents,
      rawComponents: (template.components || []).map((component: any) => ({
        type: component?.type,
        format: component?.format,
        variableCount: String(component?.text || "").match(/\{\{[^}]+\}\}/g)?.length || 0,
        hasDocumentExample: Boolean(component?.example?.header_handle?.length),
      })),
    });

    return variableComponents;
  } catch (error: any) {
    console.warn("[WHATSAPP DOCUMENT] Template metadata lookup failed:", { templateName, message: error?.message || error });
    if (expectedBody) {
      throw new Error(error?.message || "Could not verify the approved quotation template.");
    }
    return undefined;
  }
}

async function sendDocumentTemplateMessage(
  customerName: string,
  phone: string,
  document: InvoiceDocumentReference,
  templateName: string,
  textValues: DocumentTemplateTextValues = {
    positional: [customerName],
    named: { customer_name: customerName },
  },
  expectedBody?: string,
) {
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!phoneNumberId) {
    return { status: "skipped" as const, reason: "WHATSAPP_PHONE_NUMBER_ID is not configured" };
  }

  const recipient = normalizeWhatsappRecipient(phone);
  if (!recipient || recipient.length < 10) {
    return { status: "skipped" as const, reason: "Customer phone number is invalid for WhatsApp" };
  }

  const discoveredComponents = await getApprovedDocumentTemplateComponents(
    phoneNumberId,
    customerName,
    document,
    templateName,
    textValues,
    expectedBody,
  );
  const componentVariants: InvoiceTemplateComponent[][] = discoveredComponents
    ? [discoveredComponents]
    : [[
        {
          type: "header",
          parameters: [createInvoiceDocumentParameter(document)],
        },
        {
          type: "body",
          parameters: [{ type: "text", text: customerName }],
        },
      ]];

  let lastBody: any = {};
  for (const components of componentVariants) {
    const response = await whatsappGraphRequest(
      `/v23.0/${encodeURIComponent(phoneNumberId)}/messages`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: recipient,
          type: "template",
          template: {
            name: templateName,
            language: { code: "en_US" },
            components,
          },
        }),
      },
    );
    const body = await response.json().catch(() => ({}));
    if (response.ok && body.messages?.[0]?.id) {
      return {
        status: "sent" as const,
        messageId: body.messages[0].id as string,
      };
    }

    lastBody = body;
    console.warn("[WHATSAPP DOCUMENT] Template request rejected:", {
      templateName,
      componentTypes: components.map((component) => component.type),
      parameterCounts: components.map((component) => component.parameters.length),
      errorCode: body?.error?.code,
      errorMessage: body?.error?.message,
    });
    break;
  }

  throw new Error(whatsappErrorMessage(lastBody, `WhatsApp rejected the ${templateName} template message.`));
}

async function seedHsnCodes() {
  const existing = await storage.getHsnCodes();
  const existingCodes = new Set(existing.map(h => h.code));
  for (const item of BUILT_IN_HSN_CODES) {
    if (!existingCodes.has(item.code)) {
      await storage.createHsnCode(item);
    }
  }
}

/**
 * Migrates old AG/AGNX daily and monthly invoice numbers to financial-year
 * format. Monthly sequence numbers are retained when available. Safe to rerun.
 */
async function migrateInvoicesToFinancialYearFormat(): Promise<number> {
  if (mongoose.connection.readyState !== 1) return 0;
  const InvoiceModel = mongoose.model("Invoice");
  const invoices = await InvoiceModel.find().select("_id invoiceNo").lean() as any[];
  const changes = planInvoiceFinancialYearMigration(invoices.map((invoice) => ({
    id: String(invoice._id),
    invoiceNo: String(invoice.invoiceNo || ""),
  })));
  if (changes.length === 0) return 0;

  const result = await InvoiceModel.bulkWrite(
    changes.map((change) => ({
      updateOne: {
        filter: { _id: change.id, invoiceNo: change.previousInvoiceNo },
        update: { $set: { invoiceNo: change.invoiceNo } },
      },
    })),
    { ordered: true },
  );
  const updated = result.modifiedCount || 0;
  console.log(`[invoice-migration] Converted ${updated} AG/AGNX invoices to financial-year format.`);
  return updated;
}

async function migrateLegacyUpiPaymentMethods(): Promise<number> {
  if (mongoose.connection.readyState !== 1) return 0;

  const legacyUpi = /^\s*upi\s*$/i;
  const arrayOptions = { arrayFilters: [{ "payment.method": legacyUpi }] };
  const arrayFilter = { payments: { $elemMatch: { method: legacyUpi } } };
  const updates = [
    await JobCardModel.updateMany(
      arrayFilter,
      { $set: { "payments.$[payment].method": UPI_GPAY_PAYMENT_METHOD } },
      arrayOptions,
    ),
    await JobCardModel.updateMany(
      { "perBusinessPayments.Auto Gamma.method": legacyUpi },
      { $set: { "perBusinessPayments.Auto Gamma.method": UPI_GPAY_PAYMENT_METHOD } },
    ),
    await JobCardModel.updateMany(
      { "perBusinessPayments.AGNX.method": legacyUpi },
      { $set: { "perBusinessPayments.AGNX.method": UPI_GPAY_PAYMENT_METHOD } },
    ),
    await InvoiceModel.updateMany(
      arrayFilter,
      { $set: { "payments.$[payment].method": UPI_GPAY_PAYMENT_METHOD } },
      arrayOptions,
    ),
    await InvoiceModel.updateMany(
      { paymentMethod: legacyUpi },
      { $set: { paymentMethod: UPI_GPAY_PAYMENT_METHOD } },
    ),
    await TechnicianSalaryRecordModel.updateMany(
      arrayFilter,
      { $set: { "payments.$[payment].method": UPI_GPAY_PAYMENT_METHOD } },
      arrayOptions,
    ),
    await VendorPurchaseModel.updateMany(
      arrayFilter,
      { $set: { "payments.$[payment].method": UPI_GPAY_PAYMENT_METHOD } },
      arrayOptions,
    ),
    await ExpenseModel.updateMany(
      { paymentMode: legacyUpi },
      { $set: { paymentMode: UPI_GPAY_PAYMENT_METHOD } },
    ),
    await ResellOrderModel.updateMany(
      { paymentMode: legacyUpi },
      { $set: { paymentMode: UPI_GPAY_PAYMENT_METHOD } },
    ),
  ];
  const updated = updates.reduce((total, result) => total + (result.modifiedCount || 0), 0);
  console.log(`[payment-method-migration] Converted ${updated} stored UPI values to "${UPI_GPAY_PAYMENT_METHOD}".`);
  return updated;
}

const LEGACY_WHATSAPP_STAGE_MAP: Record<string, string> = {
  "New": "NEW",
  "Form Submitted": "FORM_SUBMITTED",
  "Follow-up Required": "FOLLOW_UP_REQUIRED",
  "Booking Confirmed": "BOOKING_CONFIRMED",
  "Booking Cancelled": "BOOKING_CANCELLED",
  "Completed": "COMPLETED",
  "Lost": "LOST",
};

async function migrateLegacyWhatsAppInquiries(): Promise<number> {
  if (mongoose.connection.readyState !== 1) return 0;
  const collection = WhatsAppInquiryModel.collection;
  const legacyDocs = await collection.find({
    $or: [
      { phoneNumber: { $exists: true } },
      { vehicle: { $exists: true } },
      { service: { $exists: true } },
      { price: { $exists: true } },
    ],
  }).toArray();

  let migrated = 0;
  for (const doc of legacyDocs as any[]) {
    const now = new Date().toISOString();
    await collection.updateOne(
      { _id: doc._id },
      {
        $set: {
          phone: doc.phone ?? doc.phoneNumber ?? "",
          whatsappContactName: doc.whatsappContactName ?? "",
          vehicleModel: doc.vehicleModel ?? doc.vehicle ?? "",
          vehicleCategory: doc.vehicleCategory ?? "",
          serviceName: doc.serviceName ?? doc.service ?? "",
          quotedPrice: doc.quotedPrice ?? doc.price ?? 0,
          currency: doc.currency ?? "INR",
          appointmentDate: doc.appointmentDate ?? "",
          appointmentTime: doc.appointmentTime ?? "",
          timezone: doc.timezone ?? "Asia/Kolkata",
          notes: doc.notes ?? "",
          stage: LEGACY_WHATSAPP_STAGE_MAP[doc.stage] ?? doc.stage ?? "NEW",
          bookingId: doc.bookingId ?? "",
          assignedTo: doc.assignedTo ?? "",
          source: doc.source ?? "whatsapp",
          createdAt: doc.createdAt ?? now,
          updatedAt: now,
        },
        $unset: {
          phoneNumber: "",
          vehicle: "",
          service: "",
          price: "",
        },
      },
    );
    migrated++;
  }
  if (migrated > 0) {
    console.log(`[whatsapp-inquiries] Migrated ${migrated} legacy records to the database contract.`);
  }
  return migrated;
}

async function seedWhatsAppInquiryDevelopmentData() {
  if (process.env.NODE_ENV !== "development" || mongoose.connection.readyState !== 1) return;

  const samples = [
    {
      externalInquiryId: "dev-whatsapp-sairaj-koyande",
      customerName: "Sairaj Koyande",
      phone: "+919619523254",
      whatsappContactName: "Sairaj Koyande",
      vehicleModel: "Ajajja",
      vehicleCategory: "Small Cars",
      serviceName: "Foam Washing",
      quotedPrice: 400,
      currency: "INR",
      appointmentDate: "2026-08-06",
      appointmentTime: "15:00",
      timezone: "Asia/Kolkata",
      stage: "BOOKING_CONFIRMED",
      bookingId: "AD-MSHPLCMP",
      source: "whatsapp",
      createdAt: new Date("2026-08-06T09:00:00Z").toISOString(),
    },
    {
      externalInquiryId: "dev-whatsapp-abhijeet-singh",
      customerName: "Abhijeet Singh",
      phone: "+918600126395",
      whatsappContactName: "Abhijeet Singh",
      vehicleModel: "Xyz",
      vehicleCategory: "Mid-size Sedan / Compact SUV / MUV",
      serviceName: "Ceramic Coating – MENZA PRO",
      quotedPrice: 21000,
      currency: "INR",
      appointmentDate: "2026-08-07",
      appointmentTime: "14:00",
      timezone: "Asia/Kolkata",
      stage: "FORM_SUBMITTED",
      source: "whatsapp",
      createdAt: new Date("2026-08-06T10:00:00Z").toISOString(),
    },
  ];

  for (const sample of samples) {
    await WhatsAppInquiryModel.updateOne(
      { $or: [{ externalInquiryId: sample.externalInquiryId }, { customerName: sample.customerName }] },
      { $set: { ...sample, updatedAt: new Date().toISOString() } },
      { upsert: true },
    );
  }
  console.log("[whatsapp-inquiries] Development seed data synchronized.");
}

const airavataStageSchema = z.enum([
  "NEW",
  "FORM_SUBMITTED",
  "FOLLOW_UP_REQUIRED",
  "BOOKING_CONFIRMED",
  "BOOKING_CANCELLED",
  "COMPLETED",
  "LOST",
]);

const airavataEventSchema = z.object({
  eventType: z.enum([
    "inquiry.created",
    "inquiry.updated",
    "booking.confirmed",
    "booking.cancelled",
  ]),
  eventId: z.string().min(1),
  sourceSystem: z.string().min(1),
  source: z.string().min(1),
  externalInquiryId: z.string().min(1),
  customer: z.object({
    name: z.string().min(1),
    phone: z.string().min(1),
    whatsappContactName: z.string().optional(),
  }).optional(),
  vehicle: z.object({
    model: z.string().optional(),
    category: z.string().optional(),
  }).optional(),
  service: z.object({
    name: z.string().optional(),
    quotedPrice: z.coerce.number().optional(),
    currency: z.string().optional(),
  }).optional(),
  appointment: z.object({
    date: z.string().optional(),
    time: z.string().optional(),
    timezone: z.string().optional(),
    notes: z.string().optional(),
  }).optional(),
  stage: airavataStageSchema.optional(),
  references: z.object({
    airavataContactId: z.string().optional(),
    airavataConversationId: z.string().optional(),
  }).optional(),
  booking: z.object({
    bookingId: z.string().optional(),
    date: z.string().optional(),
    time: z.string().optional(),
  }).optional(),
  occurredAt: z.string().datetime({ offset: true }).optional(),
}).superRefine((event, ctx) => {
  if (event.eventType === "inquiry.created") {
    if (!event.customer) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["customer"], message: "customer is required for inquiry.created" });
    }
    if (!event.vehicle) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["vehicle"], message: "vehicle is required for inquiry.created" });
    }
    if (!event.service) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["service"], message: "service is required for inquiry.created" });
    }
  }
  if (event.eventType === "booking.confirmed" && !event.booking) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["booking"], message: "booking is required for booking.confirmed" });
  }
});

function isValidAiravataIntegrationKey(providedKey: string | undefined): boolean {
  const configuredKey = process.env.AIRAVATA_INTEGRATION_SECRET;
  if (!configuredKey || !providedKey) return false;
  const configured = Buffer.from(configuredKey);
  const provided = Buffer.from(providedKey);
  return configured.length === provided.length && crypto.timingSafeEqual(configured, provided);
}

function addIfDefined(target: Record<string, unknown>, key: string, value: unknown) {
  if (value !== undefined) target[key] = value;
}

async function handleAiravataWhatsAppInquiry(event: z.infer<typeof airavataEventSchema>) {
  const now = new Date().toISOString();
  const stage =
    event.stage ??
    (event.eventType === "booking.confirmed"
      ? "BOOKING_CONFIRMED"
      : event.eventType === "booking.cancelled"
        ? "BOOKING_CANCELLED"
        : undefined);

  let eventRecord;
  try {
    eventRecord = await AiravataIntegrationEventModel.create({
      sourceSystem: event.sourceSystem,
      externalEventId: event.eventId,
      externalInquiryId: event.externalInquiryId,
      occurredAt: event.occurredAt ?? now,
      status: "PROCESSING",
    });
  } catch (error: any) {
    if (error?.code !== 11000) throw error;
    const duplicateEvent = await AiravataIntegrationEventModel.findOne({
      sourceSystem: event.sourceSystem,
      externalEventId: event.eventId,
    });
    const duplicateInquiry = duplicateEvent?.inquiryId
      ? await WhatsAppInquiryModel.findById(duplicateEvent.inquiryId)
      : await WhatsAppInquiryModel.findOne({
          sourceSystem: event.sourceSystem,
          externalInquiryId: event.externalInquiryId,
        });
    return {
      accepted: true,
      duplicate: true,
      inquiryId: duplicateInquiry?._id.toString() ?? duplicateEvent?.inquiryId ?? "",
      stage: duplicateInquiry?.stage ?? duplicateEvent?.stage ?? stage ?? "NEW",
    };
  }

  const update: Record<string, unknown> = {
    sourceSystem: event.sourceSystem,
    source: event.source,
    externalInquiryId: event.externalInquiryId,
    externalEventId: event.eventId,
    updatedAt: now,
  };
  addIfDefined(update, "customerName", event.customer?.name);
  addIfDefined(update, "phone", event.customer?.phone);
  addIfDefined(update, "whatsappContactName", event.customer?.whatsappContactName);
  addIfDefined(update, "vehicleModel", event.vehicle?.model);
  addIfDefined(update, "vehicleCategory", event.vehicle?.category);
  addIfDefined(update, "serviceName", event.service?.name);
  addIfDefined(update, "quotedPrice", event.service?.quotedPrice);
  addIfDefined(update, "currency", event.service?.currency);
  addIfDefined(update, "appointmentDate", event.appointment?.date ?? event.booking?.date);
  addIfDefined(update, "appointmentTime", event.appointment?.time ?? event.booking?.time);
  addIfDefined(update, "timezone", event.appointment?.timezone);
  addIfDefined(update, "notes", event.appointment?.notes);
  addIfDefined(update, "bookingId", event.booking?.bookingId);
  addIfDefined(update, "airavataContactId", event.references?.airavataContactId);
  addIfDefined(update, "airavataConversationId", event.references?.airavataConversationId);
  addIfDefined(update, "stage", stage);
  if (stage === "FORM_SUBMITTED") update.formSubmittedAt = event.occurredAt ?? now;
  if (stage === "BOOKING_CONFIRMED") update.confirmedAt = event.occurredAt ?? now;

  try {
    const inquiry = await WhatsAppInquiryModel.findOneAndUpdate(
      {
        sourceSystem: event.sourceSystem,
        externalInquiryId: event.externalInquiryId,
      },
      {
        $set: update,
        $setOnInsert: { createdAt: event.occurredAt ?? now },
      },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
    );
    if (!inquiry) throw new Error("Unable to upsert WhatsApp inquiry");

    await AiravataIntegrationEventModel.findByIdAndUpdate(eventRecord._id, {
      $set: {
        status: "COMPLETED",
        inquiryId: inquiry._id.toString(),
        stage: inquiry.stage,
      },
    });

    return {
      accepted: true,
      duplicate: false,
      inquiryId: inquiry._id.toString(),
      stage: inquiry.stage,
    };
  } catch (error) {
    await AiravataIntegrationEventModel.findByIdAndDelete(eventRecord._id);
    throw error;
  }
}

export async function registerRoutes(
  httpServer: Server,
  app: Express,
): Promise<Server> {
  await connectDB();
  await migrateInvoicesToFinancialYearFormat();
  await migrateLegacyUpiPaymentMethods();
  await migrateLegacyWhatsAppInquiries();
  await seedHsnCodes();
  await seedWhatsAppInquiryDevelopmentData();
  startPpfInspectionReminderScheduler();

  app.use(cookieParser());

  app.patch("/api/inquiries/:id", async (req, res) => {
    try {
      const inquiry = await storage.updateInquiry(req.params.id, req.body);
      if (!inquiry)
        return res.status(404).json({ message: "Inquiry not found" });
      res.json(inquiry);
    } catch (error) {
      res.status(400).json({ message: "Invalid input" });
    }
  });

function normalizeLicensePlate(value: unknown) {
  if (typeof value !== "string") return value;
  const compact = value.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const isBharatSeries = /^\d{2}BH/.test(compact);
  const parts = isBharatSeries
    ? [
        compact.substring(0, 2),
        compact.substring(2, 4),
        compact.substring(4, 8),
        compact.substring(8, 10),
      ]
    : [
        compact.substring(0, 2),
        compact.substring(2, 4),
        compact.substring(4, 6),
        compact.substring(6, 10),
      ];
  return parts.filter(Boolean).join(" ").trim();
}

async function normalizeJobCardPayload(body: any) {
  const ppfs = Array.isArray(body?.ppfs)
    ? await Promise.all(body.ppfs.map(async (ppf: any) => {
        const ppfMaster = ppf.ppfId
          ? await PPFMasterModel.findById(String(ppf.ppfId)).lean()
          : null;
        const masterRolls = Array.isArray(ppfMaster?.rolls) ? ppfMaster.rolls : [];
        const sourceRolls = Array.isArray(ppf.rollsUsed) && ppf.rollsUsed.length > 0
          ? ppf.rollsUsed
          : ppf.rollId || ppf.rollName
            ? [ppf]
            : [];
        const rollsUsed = sourceRolls
          .map((roll: any) => {
            const rollName = String(roll.rollName || ppf.rollName || "");
            const matchingMasterRoll = masterRolls.find((masterRoll: any) =>
              String(masterRoll.name || "").trim().toLowerCase() === rollName.trim().toLowerCase(),
            );
            const rollId = String(
              roll.rollId ||
              (roll as any).id ||
              roll._id ||
              matchingMasterRoll?._id ||
              (matchingMasterRoll as any)?.id ||
              "",
            );
            return {
              rollId,
              rollName: rollName || matchingMasterRoll?.name || "Unknown Roll",
              rollUsed: Number(roll.rollUsed ?? ppf.rollUsed ?? 0) || 0,
            };
          })
          .filter((roll: any) => roll.rollId && roll.rollUsed > 0);
        const rollUsed =
          rollsUsed.reduce((total: number, roll: any) => total + roll.rollUsed, 0) ||
          Number(ppf.rollUsed) ||
          0;
        return { ...ppf, rollUsed, rollsUsed };
      }))
    : body?.ppfs;

  return {
    ...body,
    licensePlate: normalizeLicensePlate(body?.licensePlate),
    ppfs,
  };
}

  // Session middleware
  app.set("trust proxy", 1);
  app.use((req, res, next) => {
    console.log(`${new Date().toISOString()} [express] ${req.method} ${req.path}`);
    next();
  });

  app.use(
    session({
      secret: process.env.SESSION_SECRET || "default_secret",
      store: storage.sessionStore,
      name: "sid",
      proxy: true,
      cookie: {
        secure: false,
        sameSite: "lax",
        httpOnly: true,
        maxAge: 30 * 24 * 60 * 60 * 1000,
      },
      rolling: true,
      resave: true,
      saveUninitialized: true,
    }),
  );

  // Server-to-server Airavata receiver. This intentionally does not use the
  // browser session; authentication is only through the integration secret.
  app.post("/api/integrations/airavata/whatsapp-inquiries", async (req, res) => {
    if (!isValidAiravataIntegrationKey(req.get("X-Airavata-Integration-Key"))) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    try {
      const event = airavataEventSchema.parse(req.body);
      const result = await handleAiravataWhatsAppInquiry(event);
      return res.status(200).json(result);
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({
          message: "Invalid Airavata event",
          issues: error.issues,
        });
      }
      console.error("[airavata-integration] Failed to process event:", error);
      return res.status(500).json({ message: "Integration event could not be processed" });
    }
  });

// Clear logs for production once fixed
app.use((req, res, next) => {
  if (req.url.startsWith("/api/")) {
    console.log(`${new Date().toISOString()} [API] ${req.method} ${req.url} - sid: ${req.cookies?.sid ? "exists" : "missing"} - user: ${(req.session as any)?.userId || "none"}`);
  }
  next();
});

  // Auth Routes
  app.post(api.auth.login.path, async (req, res) => {
    try {
      const { email, password } = api.auth.login.input.parse(req.body);
      const user = await storage.getUserByEmail(email);

      if (!user || user.password !== password) {
        // Simple password check for now as per instructions (no hash mentioned, but recommended)
        // For production, use bcrypt.
        return res.status(401).json({ message: "Invalid email or password" });
      }

      (req.session as any).userId = user.id;
      res.json({ id: user.id, email: user.email });
    } catch (error) {
      res.status(400).json({ message: "Invalid input" });
    }
  });

  app.post(api.auth.logout.path, (req, res) => {
    req.session.destroy(() => {
      res.sendStatus(200);
    });
  });

  app.get(api.auth.me.path, async (req, res) => {
    const userId = (req.session as any).userId;
    if (!userId) return res.sendStatus(401);

    const user = await storage.getUser(userId);
    if (!user) return res.sendStatus(401);

    res.json({ id: user.id, email: user.email, name: user.name });
  });

  app.get("/api/integrations/airavata/outbound-status", async (req, res) => {
    if (!(req.session as any).userId) return res.sendStatus(401);
    res.set("Cache-Control", "no-store");
    try {
      res.json(getLiveChatReportingStatus(process.env, await loadLiveChatReportStatus()));
    } catch {
      res.status(503).json({ message: "Unable to load Live Chat recording status. Try refreshing again." });
    }
  });

  app.get("/api/whatsapp-live-chat/atwassup/conversations", async (req, res) => {
    res.setHeader("Cache-Control", "no-store, private");
    if (!(req.session as any).userId) return res.sendStatus(401);
    const status = z.enum(["SENT", "OPEN", "CLOSED", "ALL"])
      .safeParse(req.query.status || "OPEN");
    const limit = z.coerce.number().int().min(1).max(100).safeParse(req.query.limit ?? 50);
    const search = z.string().trim().max(200).optional().safeParse(req.query.search);
    const before = z.string().trim().max(100).optional().safeParse(req.query.before);
    if (!status.success || !limit.success || !search.success || !before.success ||
        (before.data && !Number.isFinite(Date.parse(before.data)))) {
      return res.status(400).json({ message: "Invalid AtWassup conversation filters." });
    }
    try {
      res.json(await getAiravataConversations({
        status: status.data,
        limit: limit.data,
        search: search.data || undefined,
        before: before.data || undefined,
      }));
    } catch (error: any) {
      const statusCode = error instanceof AiravataInboxError ? error.status : 502;
      console.error("[WHATSAPP LIVE CHAT] AtWassup conversation request failed:", statusCode);
      res.status(statusCode).json({
        message: error instanceof AiravataInboxError
          ? error.message
          : "AtWassup inbox request failed.",
      });
    }
  });

  app.get("/api/whatsapp-live-chat/atwassup/conversation-counts", async (req, res) => {
    res.setHeader("Cache-Control", "no-store, private");
    if (!(req.session as any).userId) return res.sendStatus(401);
    try {
      res.json(await getAiravataConversationCounts());
    } catch (error: any) {
      const statusCode = error instanceof AiravataInboxError ? error.status : 502;
      console.error("[WHATSAPP LIVE CHAT] AtWassup conversation counts failed:", statusCode);
      res.status(statusCode).json({
        message: error instanceof AiravataInboxError
          ? error.message
          : "Unable to load AtWassup conversation counts.",
      });
    }
  });

  app.get("/api/whatsapp-live-chat/atwassup/inquiries", async (req, res) => {
    res.setHeader("Cache-Control", "no-store, private");
    if (!(req.session as any).userId) return res.sendStatus(401);
    try {
      res.json(await getAiravataOpenInquiries());
    } catch (error: any) {
      const statusCode = error instanceof AiravataInboxError ? error.status : 502;
      console.error("[WHATSAPP INQUIRIES] AtWassup inquiry list failed:", statusCode);
      res.status(statusCode).json({
        message: error instanceof AiravataInboxError
          ? error.message
          : "Unable to load AtWassup WhatsApp inquiries.",
      });
    }
  });

  app.get("/api/whatsapp-live-chat/atwassup/conversations/:contactId/messages", async (req, res) => {
    res.setHeader("Cache-Control", "no-store, private");
    if (!(req.session as any).userId) return res.sendStatus(401);
    const contactId = z.string().trim().min(1).max(250).safeParse(req.params.contactId);
    const limit = z.coerce.number().int().min(1).max(100).safeParse(req.query.limit ?? 50);
    const before = z.string().trim().max(100).optional().safeParse(req.query.before);
    if (!contactId.success || !limit.success || !before.success ||
        (before.data && !Number.isFinite(Date.parse(before.data)))) {
      return res.status(400).json({ message: "Invalid AtWassup message-history filters." });
    }
    try {
      res.json(await getAiravataConversationMessages({
        contactId: contactId.data,
        limit: limit.data,
        before: before.data || undefined,
      }));
    } catch (error: any) {
      const statusCode = error instanceof AiravataInboxError ? error.status : 502;
      console.error("[WHATSAPP LIVE CHAT] AtWassup message request failed:", statusCode);
      res.status(statusCode).json({
        message: error instanceof AiravataInboxError
          ? error.message
          : "AtWassup message-history request failed.",
      });
    }
  });

  app.post("/api/whatsapp-live-chat/atwassup/messages/text", async (req, res) => {
    if (!(req.session as any).userId) return res.sendStatus(401);
    const to = z.string().trim().regex(/^\+[1-9]\d{7,14}$/).safeParse(req.body?.to);
    const text = z.string().trim().min(1).max(4096).safeParse(req.body?.text);
    const clientMessageId = z.string().trim().min(1).max(128).safeParse(req.body?.clientMessageId);
    if (!to.success || !text.success || !clientMessageId.success) {
      return res.status(400).json({ message: "Enter a valid international recipient and message." });
    }
    try {
      const sent = await sendAiravataTextMessage({
        to: to.data,
        text: text.data,
        clientMessageId: clientMessageId.data,
      });
      res.status(sent.httpStatus).json(sent.result);
    } catch (error: any) {
      const statusCode = error instanceof AiravataInboxError ? error.status : 502;
      console.error("[WHATSAPP LIVE CHAT] AtWassup text-send request failed:", statusCode);
      res.status(statusCode).json({
        message: error instanceof AiravataInboxError
          ? error.message
          : "AtWassup text-send request failed.",
      });
    }
  });

  app.get("/api/qz-certificate", (req, res) => {
    if (!(req.session as any).userId) return res.sendStatus(401);

    const certificate = process.env.QZ_CERTIFICATE?.trim();
    if (!certificate) {
      return res.status(503).json({
        message: "QZ certificate is not configured on the server.",
      });
    }

    res.type("text/plain").send(certificate);
  });

  app.post("/api/sign-message", (req, res) => {
    if (!(req.session as any).userId) return res.sendStatus(401);

    const privateKey = process.env.QZ_PRIVATE_KEY?.trim();
    if (!privateKey) {
      return res.status(503).json({
        message: "QZ private key is not configured on the server.",
      });
    }

    const parsed = z.object({ request: z.string().min(1) }).safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ message: "QZ signing request is invalid." });
    }

    try {
      const signer = crypto.createSign("RSA-SHA1");
      signer.update(parsed.data.request, "utf8");
      signer.end();
      const signature = signer.sign(privateKey, "base64");
      res.json({ signature });
    } catch (error) {
      console.error("[qz] Failed to sign message:", error);
      res.status(500).json({ message: "QZ message signing failed." });
    }
  });

  app.patch("/api/user", async (req, res) => {
    const userId = (req.session as any).userId;
    if (!userId) return res.sendStatus(401);

    try {
      const user = await storage.updateUser(userId, req.body);
      if (!user) return res.status(404).json({ message: "User not found" });
      res.json({ id: user.id, email: user.email, name: user.name });
    } catch (error) {
      res.status(400).json({ message: "Invalid input" });
    }
  });

  // Dashboard Route
  app.get("/api/dashboard", async (req, res) => {
    if (!(req.session as any).userId) {
      return res.status(401).send("Unauthorized");
    }
    try {
      const data = await storage.getDashboardData();
      res.json(data);
    } catch (error: any) {
      console.error("Error fetching dashboard data:", error);
      res
        .status(500)
        .json({ message: error.message || "Internal server error" });
    }
  });

  // Customer Routes
  app.get("/api/customers", async (req, res) => {
    try {
      const customers = await (storage as any).getCustomers();
      res.json(customers);
    } catch (error: any) {
      console.error("Error fetching customers:", error);
      res
        .status(500)
        .json({ message: error.message || "Internal server error" });
    }
  });

  app.get("/api/customers/by-phone/:phone", async (req, res) => {
    try {
      const { phone } = req.params;
      const customerData = await (storage as any).getJobCardsByPhone(phone);
      if (customerData) {
        res.json(customerData);
      } else {
        res.status(404).json({ message: "Customer not found" });
      }
    } catch (error: any) {
      console.error("Error fetching customer by phone:", error);
      res.status(500).json({ message: error.message || "Internal server error" });
    }
  });

  // Masters Routes
  app.get(api.masters.services.list.path, async (req, res) => {
    const services = await storage.getServices();
    res.json(services);
  });

  app.post(api.masters.services.create.path, async (req, res) => {
    try {
      const input = api.masters.services.create.input.parse(req.body);
      const service = await storage.createService(input);
      res.status(201).json(service);
    } catch (error) {
      res.status(400).json({ message: "Invalid input" });
    }
  });

  app.patch("/api/masters/services/:id", async (req, res) => {
    try {
      const service = await storage.updateService(req.params.id, req.body);
      if (!service)
        return res.status(404).json({ message: "Service not found" });
      res.json(service);
    } catch (error) {
      res.status(400).json({ message: "Invalid input" });
    }
  });

  app.delete("/api/masters/services/:id", async (req, res) => {
    const success = await storage.deleteService(req.params.id);
    if (!success) return res.status(404).json({ message: "Service not found" });
    res.json({ message: "Service deleted" });
  });

  app.get(api.masters.ppf.list.path, async (req, res) => {
    const ppfs = await storage.getPPFs();
    res.json(ppfs);
  });

  app.post(api.masters.ppf.create.path, async (req, res) => {
    try {
      const ppf = await storage.createPPF(req.body);
      res.status(201).json(ppf);
    } catch (error) {
      res.status(400).json({ message: "Invalid input" });
    }
  });

  app.patch("/api/masters/ppf/:id", async (req, res) => {
    try {
      const ppf = await storage.updatePPF(req.params.id, req.body);
      if (!ppf) return res.status(404).json({ message: "PPF not found" });
      res.json(ppf);
    } catch (error) {
      res.status(400).json({ message: "Invalid input" });
    }
  });

  app.delete("/api/masters/ppf/:id", async (req, res) => {
    const success = await storage.deletePPF(req.params.id);
    if (!success) return res.status(404).json({ message: "PPF not found" });
    res.json({ message: "PPF deleted" });
  });

  app.get(api.masters.accessories.list.path, async (req, res) => {
    const accessories = await storage.getAccessories();
    res.json(accessories);
  });

  app.post(api.masters.accessories.create.path, async (req, res) => {
    try {
      const payload = api.masters.accessories.create.input.parse(req.body);
      const accessory = await storage.createAccessory(payload);
      res.status(201).json(accessory);
    } catch (error) {
      res.status(400).json({ message: "Invalid input" });
    }
  });

  app.get(api.masters.accessories.categories.list.path, async (req, res) => {
    const categories = await storage.getAccessoryCategories();
    res.json(categories);
  });

  app.post(api.masters.accessories.categories.create.path, async (req, res) => {
    try {
      const { name } = api.masters.accessories.categories.create.input.parse(
        req.body,
      );
      const category = await storage.createAccessoryCategory(name);
      res.status(201).json(category);
    } catch (error) {
      res.status(400).json({ message: "Invalid input" });
    }
  });

  app.patch("/api/masters/accessory-categories/:id", async (req, res) => {
    try {
      const category = await storage.updateAccessoryCategory(
        req.params.id,
        req.body.name,
      );
      if (!category)
        return res.status(404).json({ message: "Category not found" });
      res.json(category);
    } catch (error) {
      res.status(400).json({ message: "Invalid input" });
    }
  });

  app.delete("/api/masters/accessory-categories/:id", async (req, res) => {
    const success = await storage.deleteAccessoryCategory(req.params.id);
    if (!success)
      return res.status(404).json({ message: "Category not found" });
    res.json({ message: "Category deleted" });
  });

  app.patch("/api/masters/accessories/:id", async (req, res) => {
    try {
      const payload = api.masters.accessories.update.input.parse(req.body);
      const accessory = await storage.updateAccessory(req.params.id, payload);
      if (!accessory)
        return res.status(404).json({ message: "Accessory not found" });
      res.json(accessory);
    } catch (error) {
      res.status(400).json({ message: "Invalid input" });
    }
  });

  app.delete("/api/masters/accessories/:id", async (req, res) => {
    const success = await storage.deleteAccessory(req.params.id);
    if (!success)
      return res.status(404).json({ message: "Accessory not found" });
    res.json({ message: "Accessory deleted" });
  });

  // HSN Code Routes
  app.get("/api/masters/hsn-codes", async (req, res) => {
    const codes = await storage.getHsnCodes();
    res.json(codes);
  });

  app.post("/api/masters/hsn-codes", async (req, res) => {
    try {
      const { code, description } = req.body;
      if (!code || !description) return res.status(400).json({ message: "code and description are required" });
      const created = await storage.createHsnCode({ code, description });
      res.status(201).json(created);
    } catch (error) {
      res.status(400).json({ message: "Invalid input or duplicate code" });
    }
  });

  app.patch("/api/masters/hsn-codes/:id", async (req, res) => {
    try {
      const updated = await storage.updateHsnCode(req.params.id, req.body);
      if (!updated) return res.status(404).json({ message: "HSN Code not found" });
      res.json(updated);
    } catch (error) {
      res.status(400).json({ message: "Invalid input" });
    }
  });

  app.delete("/api/masters/hsn-codes/:id", async (req, res) => {
    const success = await storage.deleteHsnCode(req.params.id);
    if (!success) return res.status(404).json({ message: "HSN Code not found" });
    res.json({ message: "HSN Code deleted" });
  });

  app.get(api.masters.vehicleTypes.list.path, async (req, res) => {
    const types = await storage.getVehicleTypes();
    res.json(types);
  });

  app.post(api.masters.vehicleTypes.create.path, async (req, res) => {
    try {
      const { name } = api.masters.vehicleTypes.create.input.parse(req.body);
      const type = await storage.createVehicleType(name);
      res.status(201).json(type);
    } catch (error) {
      res.status(400).json({ message: "Invalid input" });
    }
  });

  // Technician Routes
  app.get(api.technicians.list.path, async (req, res) => {
    const technicians = await storage.getTechnicians();
    res.json(technicians);
  });

  app.get(api.technicians.ppfWork.path, async (req, res) => {
    const month = Number(req.query.month);
    const year = Number(req.query.year);
    if (!Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(year) || year < 2000) {
      return res.status(400).json({ message: "Choose a valid month and year." });
    }

    try {
      const technicians = await storage.getTechnicians();
      const technician = technicians.find((item) => String(item.id) === req.params.id);
      if (!technician) return res.status(404).json({ message: "Technician not found." });

      const monthPrefix = `${year}-${String(month).padStart(2, "0")}-`;
      const completedJobCards = await JobCardModel.find({
        status: "Completed",
        completedDate: { $regex: `^${monthPrefix}` },
        "ppfs.0": { $exists: true },
      })
        .select("_id jobNo status completedDate customerName make model year licensePlate vehicleType ppfs.technician ppfs.technicianId ppfs.name")
        .lean();
      const work = buildMonthlyTechnicianPpfWork({
        jobCards: completedJobCards as any[],
        technicianId: String(technician.id),
        technicianName: technician.name,
        allTechnicianNames: technicians.map((item) => item.name),
        month,
        year,
      });

      const jobCardIds = work.map((entry) => entry.jobCardId);
      const invoices = jobCardIds.length
        ? await InvoiceModel.find({ jobCardId: { $in: jobCardIds } })
            .select("jobCardId invoiceNo")
            .lean()
        : [];
      const invoiceNumbersByJobCard = new Map<string, string[]>();
      for (const invoice of invoices) {
        const jobCardId = String(invoice.jobCardId || "");
        const invoiceNo = String(invoice.invoiceNo || "").trim();
        if (!jobCardId || !invoiceNo) continue;
        const current = invoiceNumbersByJobCard.get(jobCardId) || [];
        if (!current.includes(invoiceNo)) current.push(invoiceNo);
        invoiceNumbersByJobCard.set(jobCardId, current);
      }

      const entries = work.map((entry) => ({
        ...entry,
        invoiceNumbers: (invoiceNumbersByJobCard.get(entry.jobCardId) || []).sort(),
      }));
      return res.json({ month, year, completedVehicleCount: entries.length, entries });
    } catch (error: any) {
      console.error("[Technician PPF work] Failed to load monthly history:", error?.message || error);
      return res.status(500).json({ message: "Could not load completed PPF vehicles." });
    }
  });

  app.post(api.technicians.create.path, async (req, res) => {
    try {
      const input = api.technicians.create.input.parse(req.body);
      const technician = await storage.createTechnician(input);
      res.status(201).json(technician);
    } catch (error) {
      res.status(400).json({ message: "Invalid input" });
    }
  });

  app.patch("/api/technicians/:id", async (req, res) => {
    try {
      const technician = await storage.updateTechnician(
        req.params.id,
        req.body,
      );
      if (!technician)
        return res.status(404).json({ message: "Technician not found" });
      res.json(technician);
    } catch (error) {
      res.status(400).json({ message: "Invalid input" });
    }
  });

  app.delete("/api/technicians/:id", async (req, res) => {
    const success = await storage.deleteTechnician(req.params.id);
    if (!success)
      return res.status(404).json({ message: "Technician not found" });
    res.json({ message: "Technician deleted" });
  });

  // Employee Loans
  app.get(api.employeeLoans.list.path, async (req, res) => {
    if (!(req.session as any).userId) return res.sendStatus(401);
    try {
      res.json(await storage.getEmployeeLoans());
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  app.post(api.employeeLoans.create.path, async (req, res) => {
    if (!(req.session as any).userId) return res.sendStatus(401);
    try {
      const input = api.employeeLoans.create.input.parse(req.body);
      res.status(201).json(await storage.createEmployeeLoan(input));
    } catch (error: any) {
      res.status(400).json({ message: error instanceof z.ZodError ? error.issues[0]?.message : error.message });
    }
  });

  app.post(api.employeeLoans.addRepayment.path, async (req, res) => {
    if (!(req.session as any).userId) return res.sendStatus(401);
    try {
      const input = api.employeeLoans.addRepayment.input.parse(req.body);
      const loan = await storage.addLoanRepayment(String(req.params.id), input);
      if (!loan) return res.status(404).json({ message: "Loan not found" });
      res.status(201).json(loan);
    } catch (error: any) {
      res.status(400).json({ message: error instanceof z.ZodError ? error.issues[0]?.message : error.message });
    }
  });

  app.delete(api.employeeLoans.delete.path, async (req, res) => {
    if (!(req.session as any).userId) return res.sendStatus(401);
    try {
      const deleted = await storage.deleteEmployeeLoan(String(req.params.id));
      if (!deleted) return res.status(404).json({ message: "Loan not found" });
      res.json({ message: "Loan deleted" });
    } catch (error: any) {
      res.status(400).json({ message: error.message });
    }
  });

  // Technician Salary Records
  app.get("/api/technicians/:id/salary-records", async (req, res) => {
    const records = await storage.getSalaryRecords(req.params.id);
    res.json(records);
  });

  app.post("/api/technicians/:id/salary-records", async (req, res) => {
    try {
      const record = await storage.createSalaryRecord({ ...req.body, technicianId: req.params.id });
      res.status(201).json(record);
    } catch (error) {
      res.status(400).json({ message: "Invalid input" });
    }
  });

  app.patch("/api/technicians/:id/salary-records/:recordId", async (req, res) => {
    try {
      const record = await storage.updateSalaryRecord(req.params.recordId, req.body);
      if (!record) return res.status(404).json({ message: "Record not found" });
      res.json(record);
    } catch (error) {
      res.status(400).json({ message: "Invalid input" });
    }
  });

  app.delete("/api/technicians/:id/salary-records/:recordId", async (req, res) => {
    const success = await storage.deleteSalaryRecord(req.params.recordId);
    if (!success) return res.status(404).json({ message: "Record not found" });
    res.json({ message: "Deleted" });
  });

  // Technician Absences
  app.get("/api/technicians/:id/absences", async (req, res) => {
    const absences = await storage.getAbsences(req.params.id);
    res.json(absences);
  });

  app.post("/api/technicians/:id/absences", async (req, res) => {
    try {
      const absence = await storage.createAbsence({ ...req.body, technicianId: req.params.id });
      res.status(201).json(absence);
    } catch (error) {
      res.status(400).json({ message: "Invalid input" });
    }
  });

  app.delete("/api/technicians/:id/absences/:absenceId", async (req, res) => {
    const success = await storage.deleteAbsence(req.params.absenceId);
    if (!success) return res.status(404).json({ message: "Absence not found" });
    res.json({ message: "Deleted" });
  });

  // Technician Increments
  app.get("/api/technicians/:id/increments", async (req, res) => {
    const increments = await storage.getIncrements(req.params.id);
    res.json(increments);
  });

  app.post("/api/technicians/:id/increments", async (req, res) => {
    try {
      const increment = await storage.createIncrement({ ...req.body, technicianId: req.params.id });
      // Also update the technician's current monthly salary
      await storage.updateTechnician(req.params.id, { monthlySalary: req.body.newSalary });
      res.status(201).json(increment);
    } catch (error) {
      res.status(400).json({ message: "Invalid input" });
    }
  });

  app.delete("/api/technicians/:id/increments/:incrementId", async (req, res) => {
    const success = await storage.deleteIncrement(req.params.incrementId);
    if (!success) return res.status(404).json({ message: "Increment not found" });
    res.json({ message: "Deleted" });
  });

  // Appointment Routes
  app.get(api.appointments.list.path, async (req, res) => {
    const appointments = await storage.getAppointments();
    res.json(appointments);
  });

  app.post(api.appointments.create.path, async (req, res) => {
    try {
      const input = api.appointments.create.input.parse(req.body);
      const appointment = await storage.createAppointment(input);
      res.status(201).json(appointment);
    } catch (error) {
      res.status(400).json({ message: "Invalid input" });
    }
  });

  app.patch("/api/appointments/:id", async (req, res) => {
    try {
      const appointment = await storage.updateAppointment(
        req.params.id,
        req.body,
      );
      if (!appointment)
        return res.status(404).json({ message: "Appointment not found" });
      res.json(appointment);
    } catch (error) {
      res.status(400).json({ message: "Invalid input" });
    }
  });

  app.delete("/api/appointments/:id", async (req, res) => {
    const success = await storage.deleteAppointment(req.params.id);
    if (!success)
      return res.status(404).json({ message: "Appointment not found" });
    res.json({ message: "Appointment deleted" });
  });

  // Job Cards Routes
  app.get("/api/job-cards", async (req, res) => {
    const jobs = await storage.getJobCards();
    res.json(jobs);
  });

  // Tickets
  app.get("/api/tickets", async (req, res) => {
    if (!(req.session as any).userId) return res.sendStatus(401);
    const tickets = await storage.getTickets();
    res.json(tickets);
  });

  app.post("/api/tickets", async (req, res) => {
    if (!(req.session as any).userId) return res.sendStatus(401);
    try {
      const input = insertTicketSchema.parse(req.body);
      const ticket = await storage.createTicket(input);
      res.status(201).json(ticket);
    } catch (error: any) {
      res.status(400).json({
        message: error instanceof z.ZodError ? error.issues[0]?.message : error.message,
      });
    }
  });

  app.patch("/api/tickets/:id", async (req, res) => {
    if (!(req.session as any).userId) return res.sendStatus(401);
    const ticket = await storage.updateTicket(req.params.id, req.body);
    if (!ticket) return res.sendStatus(404);
    res.json(ticket);
  });

  app.delete("/api/tickets/:id", async (req, res) => {
    if (!(req.session as any).userId) return res.sendStatus(401);
    await storage.deleteTicket(req.params.id);
    res.sendStatus(204);
  });

  // Old Customers
  app.get("/api/old-customers", async (req, res) => {
    if (!(req.session as any).userId) return res.sendStatus(401);
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 10;
    const data = await storage.getOldCustomers(page, limit);
    res.json(data);
  });

  app.post("/api/old-customers", async (req, res) => {
    if (!(req.session as any).userId) return res.sendStatus(401);
    const customer = await storage.createOldCustomer(req.body);
    res.json(customer);
  });

  app.get("/api/job-cards/:id", async (req, res) => {
    const job = await storage.getJobCard(req.params.id);
    if (!job) return res.status(404).json({ message: "Job card not found" });
    res.json(job);
  });

  app.get("/api/quotations", async (req, res) => {
    if (!(req.session as any).userId) return res.status(401).send("Unauthorized");
    res.json(await storage.getQuotations());
  });

  app.get("/api/quotations/:id", async (req, res) => {
    if (!(req.session as any).userId) return res.status(401).send("Unauthorized");
    const quotation = await storage.getQuotation(req.params.id);
    if (!quotation) return res.status(404).json({ message: "Quotation not found" });
    res.json(quotation);
  });

  app.post("/api/quotations", async (req, res) => {
    if (!(req.session as any).userId) return res.status(401).send("Unauthorized");
    try {
      const validated = insertQuotationSchema.parse(req.body);
      const quotation = await storage.createQuotation(validated);
      res.status(201).json(quotation);
    } catch (error: any) {
      res.status(400).json({ message: error?.message || "Invalid quotation" });
    }
  });

  app.patch("/api/quotations/:id", async (req, res) => {
    if (!(req.session as any).userId) return res.status(401).send("Unauthorized");
    try {
      const validated = insertQuotationSchema.partial().parse(req.body);
      const quotation = await storage.updateQuotation(req.params.id, validated);
      if (!quotation) return res.status(404).json({ message: "Quotation not found" });
      res.json(quotation);
    } catch (error: any) {
      res.status(400).json({ message: error?.message || "Invalid quotation" });
    }
  });

  app.delete("/api/quotations/:id", async (req, res) => {
    if (!(req.session as any).userId) return res.status(401).send("Unauthorized");
    const deleted = await storage.deleteQuotation(req.params.id);
    if (!deleted) return res.status(404).json({ message: "Quotation not found" });
    res.json({ message: "Quotation deleted" });
  });

  app.post("/api/invoices", async (req, res) => {
    if (!(req.session as any).userId) {
      return res.status(401).send("Unauthorized");
    }
    try {
      const invoice = await storage.createInvoice(req.body);
      res.status(201).json(invoice);
    } catch (error: any) {
      res.status(400).json({ message: error.message || "Invalid input" });
    }
  });

  app.get("/api/invoices", async (req, res) => {
    if (!(req.session as any).userId) {
      return res.status(401).send("Unauthorized");
    }
    const phone = req.query.phone as string;
    if (phone) {
      const invoices = await storage.getInvoicesByPhone(phone);
      return res.json(invoices);
    }
    const invoices = await storage.getInvoices();
    res.json(invoices);
  });

  app.get("/api/invoices/:id", async (req, res) => {
    if (!(req.session as any).userId) {
      return res.status(401).send("Unauthorized");
    }
    const invoice = await storage.getInvoice(req.params.id);
    if (!invoice) return res.status(404).json({ message: "Invoice not found" });
    res.json(invoice);
  });

  app.post("/api/invoices/:id/send-whatsapp", async (req, res) => {
    if (!(req.session as any).userId) {
      return res.status(401).send("Unauthorized");
    }

    const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    const missingWhatsAppConfig: string[] = [];
    if (!phoneNumberId) missingWhatsAppConfig.push("WHATSAPP_PHONE_NUMBER_ID");
    if (!process.env.WHATSAPP_ACCESS_TOKEN) missingWhatsAppConfig.push("WHATSAPP_ACCESS_TOKEN");
    if (!phoneNumberId || !process.env.WHATSAPP_ACCESS_TOKEN) {
      return res.status(503).json({
        message: `WhatsApp sending is not configured on this server. Set: ${missingWhatsAppConfig.join(", ")}.`,
      });
    }

    let sendStage = "load_invoice";
    try {
      const invoice = await storage.getInvoice(req.params.id);
      if (!invoice) return res.status(404).json({ message: "Invoice not found" });

      let recipient = String(invoice.phoneNumber || "").replace(/\D/g, "");
      if (recipient.startsWith("0")) recipient = `91${recipient.slice(1)}`;
      if (recipient.length === 10) recipient = `91${recipient}`;
      if (!recipient || recipient.length < 10) {
        return res.status(400).json({ message: "Customer phone number is invalid for WhatsApp." });
      }

      sendStage = "render_pdf";
      const pdf = await createInvoicePdfFromPreview(invoice);
      const filename = `Invoice_${invoice.invoiceNo}.pdf`;
      const uploadForm = new FormData();
      uploadForm.append("messaging_product", "whatsapp");
      uploadForm.append("type", "application/pdf");
      const pdfBytes = new Uint8Array(pdf.byteLength);
      pdf.copy(pdfBytes);
      uploadForm.append("file", new Blob([pdfBytes.buffer as ArrayBuffer], { type: "application/pdf" }), filename);

      sendStage = "upload_pdf_to_meta";
      const uploadResponse = await whatsappGraphRequest(
        `/v23.0/${encodeURIComponent(phoneNumberId)}/media`,
        { method: "POST", body: uploadForm },
      );
      const uploadBody = await uploadResponse.json().catch(() => ({}));
      if (!uploadResponse.ok || !uploadBody.id) {
        throw new Error(whatsappErrorMessage(uploadBody, "WhatsApp rejected the invoice PDF upload."));
      }

      sendStage = "send_invoice_template";
      const templateResult = await sendDocumentTemplateMessage(
        invoice.customerName,
        invoice.phoneNumber,
        { mediaId: uploadBody.id, filename },
        "invoice_message",
      );
      if (templateResult.status !== "sent") {
        throw new Error(templateResult.reason);
      }

      console.log("[WHATSAPP INVOICE] Meta accepted invoice message:", {
        recipient,
        messageId: templateResult.messageId,
      });

      res.json({
        templateMessageId: templateResult.messageId,
        messageId: templateResult.messageId,
        invoiceNo: invoice.invoiceNo,
        recipient,
        status: "accepted",
      });
    } catch (error: any) {
      console.error("[WHATSAPP INVOICE] Send failed:", {
        stage: sendStage,
        ...getErrorDiagnostics(error),
      });
      res.status(502).json({
        message: error?.message || "Unable to send invoice on WhatsApp.",
        stage: sendStage,
      });
    }
  });

  app.post("/api/quotations/:id/send-whatsapp", async (req, res) => {
    if (!(req.session as any).userId) {
      return res.status(401).send("Unauthorized");
    }

    const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    const missingWhatsAppConfig: string[] = [];
    if (!phoneNumberId) missingWhatsAppConfig.push("WHATSAPP_PHONE_NUMBER_ID");
    if (!process.env.WHATSAPP_ACCESS_TOKEN) missingWhatsAppConfig.push("WHATSAPP_ACCESS_TOKEN");
    if (!phoneNumberId || !process.env.WHATSAPP_ACCESS_TOKEN) {
      return res.status(503).json({
        message: `WhatsApp sending is not configured on this server. Set: ${missingWhatsAppConfig.join(", ")}.`,
      });
    }

    let sendStage = "load_quotation";
    const acceptedDocuments: Array<{ business: string; messageId: string }> = [];
    try {
      const quotation = await storage.getQuotation(req.params.id);
      if (!quotation) return res.status(404).json({ message: "Quotation not found" });

      const recipient = normalizeWhatsappRecipient(quotation.phoneNumber);
      if (!recipient || recipient.length < 10) {
        return res.status(400).json({ message: "Customer phone number is invalid for WhatsApp." });
      }
      if (!quotation.documents?.length) {
        return res.status(400).json({ message: "This quotation has no business documents to send." });
      }

      const templateName = String(
        process.env.WHATSAPP_QUOTATION_TEMPLATE_NAME || QUOTATION_WHATSAPP_TEMPLATE_NAME,
      ).trim();
      const firstName = getQuotationWhatsAppFirstName(quotation.customerName);
      for (const document of quotation.documents) {
        const printableDocument = {
          invoiceNo: quotation.quotationNo,
          jobCardId: "",
          business: document.business,
          customerName: quotation.customerName,
          phoneNumber: quotation.phoneNumber,
          emailAddress: quotation.emailAddress || "",
          customerGstNumber: quotation.customerGstNumber || "",
          vehicleInfo: `${quotation.vehicleYear || ""} ${quotation.vehicleMake || ""} ${quotation.vehicleModel || ""}`.trim(),
          vehicleMake: quotation.vehicleMake || "",
          vehicleModel: quotation.vehicleModel || "",
          vehicleYear: quotation.vehicleYear || "",
          licensePlate: quotation.licensePlate || "",
          vehicleType: quotation.vehicleType || "",
          items: document.items,
          subtotal: document.subtotal,
          discount: document.discount,
          laborCharge: document.laborCharge,
          gstPercentage: document.gstPercentage,
          gstMode: document.gstMode,
          gstAmount: document.gstAmount,
          totalAmount: document.totalAmount,
          date: quotation.date,
          isPaid: false,
          payments: [],
        };

        sendStage = `render_${document.business.replace(/\s+/g, "_").toLowerCase()}_quotation_pdf`;
        const pdf = await createInvoicePdfFromPreview(printableDocument, "quotation");
        const filename = `Quotation_${quotation.quotationNo}_${document.business.replace(/[^a-z0-9]+/gi, "_")}.pdf`;
        const uploadForm = new FormData();
        uploadForm.append("messaging_product", "whatsapp");
        uploadForm.append("type", "application/pdf");
        const pdfBytes = new Uint8Array(pdf.byteLength);
        pdf.copy(pdfBytes);
        uploadForm.append("file", new Blob([pdfBytes.buffer as ArrayBuffer], { type: "application/pdf" }), filename);

        sendStage = `upload_${document.business.replace(/\s+/g, "_").toLowerCase()}_quotation_pdf`;
        const uploadResponse = await whatsappGraphRequest(
          `/v23.0/${encodeURIComponent(phoneNumberId)}/media`,
          { method: "POST", body: uploadForm },
        );
        const uploadBody = await uploadResponse.json().catch(() => ({}));
        if (!uploadResponse.ok || !uploadBody.id) {
          throw new Error(whatsappErrorMessage(uploadBody, "WhatsApp rejected the quotation PDF upload."));
        }

        sendStage = `send_${document.business.replace(/\s+/g, "_").toLowerCase()}_quotation_template`;
        const result = await sendDocumentTemplateMessage(
          quotation.customerName,
          quotation.phoneNumber,
          { mediaId: uploadBody.id, filename },
          templateName,
          {
            positional: [firstName],
            named: {
              customer_name: firstName,
              customername: firstName,
              first_name: firstName,
              firstname: firstName,
            },
          },
          QUOTATION_WHATSAPP_TEMPLATE_BODY,
        );
        if (result.status !== "sent") throw new Error(result.reason);
        acceptedDocuments.push({ business: document.business, messageId: result.messageId });
      }

      console.log("[WHATSAPP QUOTATION] Meta accepted quotation documents:", {
        recipient,
        quotationNo: quotation.quotationNo,
        documentsSent: acceptedDocuments.length,
      });
      return res.json({
        quotationNo: quotation.quotationNo,
        recipient,
        status: "accepted",
        documentsSent: acceptedDocuments.length,
        documents: acceptedDocuments,
      });
    } catch (error: any) {
      console.error("[WHATSAPP QUOTATION] Send failed:", {
        stage: sendStage,
        acceptedDocuments: acceptedDocuments.length,
        ...getErrorDiagnostics(error),
      });
      const partialMessage = acceptedDocuments.length
        ? ` Meta accepted ${acceptedDocuments.length} document(s) before the remaining send failed; check WhatsApp before retrying.`
        : "";
      return res.status(502).json({
        message: `${error?.message || "Unable to send quotation on WhatsApp."}${partialMessage}`,
        stage: sendStage,
        acceptedDocuments,
      });
    }
  });

  app.patch("/api/invoices/:id", async (req, res) => {
    if (!(req.session as any).userId) {
      return res.status(401).send("Unauthorized");
    }
    try {
      console.log("[PATCH INVOICE] id:", req.params.id);
      const invoice = await storage.updateInvoice(req.params.id, req.body);
      if (!invoice)
        return res.status(404).json({ message: "Invoice not found" });
      res.json(invoice);
    } catch (error: any) {
      console.error("[PATCH INVOICE] Error:", error);
      res.status(400).json({ message: error.message || "Invalid input" });
    }
  });

  app.delete("/api/invoices/:id", async (req, res) => {
    if (!(req.session as any).userId) {
      return res.status(401).send("Unauthorized");
    }
    console.log(`[DELETE INVOICE ROUTE] ID: ${req.params.id}`);
    try {
      const success = await storage.deleteInvoice(req.params.id);
      if (!success) {
        return res.status(404).json({ message: "Invoice not found" });
      }
      res.json({ message: "Invoice deleted" });
    } catch (error: any) {
      console.error("[DELETE INVOICE ERROR]", error);
      res.status(500).json({ message: error.message || "Internal server error" });
    }
  });

  app.post("/api/job-cards", async (req, res) => {
    if (!(req.session as any).userId) {
      return res.status(401).send("Unauthorized");
    }
    try {
      const payload = createJobCardPayloadSchema.parse(
        await normalizeJobCardPayload(req.body),
      );
      console.log(
        "[CREATE JOB] perBusinessPayments received:",
        JSON.stringify(payload.perBusinessPayments),
      );
      const job = await storage.createJobCard(payload);
      res.json(job);
    } catch (error: any) {
      console.error("[CREATE JOB] Validation error:", error);
      res.status(400).json({ message: error?.message || "Invalid job card input" });
    }
  });

  app.post("/api/debug/reset-balances", async (req, res) => {
    if (!(req.session as any).userId) return res.sendStatus(401);
    try {
      await mongoose
        .model("Invoice")
        .updateMany({}, { $set: { payments: [], isPaid: false } });
      res.json({ message: "All balances reset to zero (payments cleared)" });
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  app.patch("/api/job-cards/:id", async (req, res) => {
    try {
      console.log("Updating job card:", req.params.id, req.body);
      const job = await storage.updateJobCard(req.params.id, req.body);
      if (!job) return res.status(404).json({ message: "Job card not found" });
      try {
        await storage.syncPpfInspectionReminders(getTodayInKolkata());
      } catch (syncError: any) {
        console.error(
          "[PPF INSPECTION] Sync after job-card update failed:",
          syncError?.message || syncError,
        );
      }
      res.json(job);
    } catch (error: any) {
      console.error("Error updating job card:", error);
      res.status(400).json({ message: error.message || "Invalid input" });
    }
  });

  app.delete("/api/job-cards/:id", async (req, res) => {
    const success = await storage.deleteJobCard(req.params.id);
    if (!success)
      return res.status(404).json({ message: "Job card not found" });
    res.json({ message: "Job card deleted" });
  });

  // Inquiry Routes
  app.get("/api/inquiries", async (req, res) => {
    const phone = req.query.phone as string;
    if (phone) {
      const inquiries = await storage.getInquiriesByPhone(phone);
      return res.json(inquiries);
    }
    const inquiries = await storage.getInquiries();
    res.json(inquiries);
  });

  app.post("/api/inquiries", async (req, res) => {
    try {
      const inquiry = await storage.createInquiry(req.body);
      let whatsapp: { status: "sent" | "skipped" | "failed"; messageId?: string; reason?: string } = {
        status: "skipped",
        reason: "Inquiry saved without WhatsApp notification",
      };

      try {
        const result = await sendInquiryTemplateMessage(inquiry.customerName, inquiry.phone);
        whatsapp = result;
      } catch (error: any) {
        whatsapp = {
          status: "failed",
          reason: error?.message || "Unable to send the inquiry template message",
        };
        console.error("[WHATSAPP INQUIRY] Template send failed:", error?.message || error);
      }

      res.status(201).json({ ...inquiry, whatsapp });
    } catch (error) {
      res.status(400).json({ message: "Invalid input" });
    }
  });

  app.delete("/api/inquiries/:id", async (req, res) => {
    const success = await storage.deleteInquiry(req.params.id);
    if (!success) return res.status(404).json({ message: "Inquiry not found" });
    res.json({ message: "Inquiry deleted" });
  });

  // Vendor Management Routes
  app.get("/api/vendors", async (req, res) => {
    const vendors = await storage.getVendors();
    res.json(vendors);
  });

  app.get("/api/vendors/:id", async (req, res) => {
    const vendor = await storage.getVendor(req.params.id);
    if (!vendor) return res.status(404).json({ message: "Vendor not found" });
    res.json(vendor);
  });

  app.post("/api/vendors", async (req, res) => {
    try {
      const vendor = await storage.createVendor(req.body);
      res.status(201).json(vendor);
    } catch (error) {
      res.status(400).json({ message: "Invalid input" });
    }
  });

  app.patch("/api/vendors/:id", async (req, res) => {
    try {
      const vendor = await storage.updateVendor(req.params.id, req.body);
      if (!vendor) return res.status(404).json({ message: "Vendor not found" });
      res.json(vendor);
    } catch (error) {
      res.status(400).json({ message: "Invalid input" });
    }
  });

  app.delete("/api/vendors/:id", async (req, res) => {
    const success = await storage.deleteVendor(req.params.id);
    if (!success) return res.status(404).json({ message: "Vendor not found" });
    res.json({ message: "Vendor deleted" });
  });

  // Vendor Purchase Routes
  // ─── Balance Invoices (dashboard detail view) ──────────────────────────────
  app.get("/api/dashboard/balance-invoices", async (req, res) => {
    if (!(req.session as any).userId) return res.status(401).send("Unauthorized");
    try {
      const invoices = await storage.getInvoices();
      const balanceInvoices = invoices
        .map(inv => {
          const paid = (inv.payments || []).reduce((s: number, p: any) => s + (p.amount || 0), 0);
          const balance = (inv.totalAmount || 0) - paid;
          return { ...inv, paidAmount: paid, balanceAmount: balance };
        })
        .filter(inv => inv.balanceAmount > 0)
        .sort((a, b) => b.balanceAmount - a.balanceAmount);
      res.json(balanceInvoices);
    } catch (e: any) {
      res.status(500).json({ message: e.message || "Internal server error" });
    }
  });

  app.get("/api/vendor-purchases", async (req, res) => {
    const vendorId = req.query.vendorId as string | undefined;
    const purchases = await storage.getVendorPurchases(vendorId);
    res.json(purchases);
  });

  app.post(
    "/api/vendor-purchases/extract",
    (req, res, next) => {
      if (!(req.session as any).userId) return res.status(401).json({ message: "Unauthorized" });
      next();
    },
    express.raw({
      type: ["application/pdf", "image/jpeg", "image/png"],
      limit: "15mb",
    }),
    async (req, res) => {
      const itemType = req.query.itemType;
      if (itemType !== "PPF" && itemType !== "Accessory") {
        return res.status(400).json({ message: "Choose PPF or Accessory before uploading a document." });
      }
      const mimeType = req.get("Content-Type")?.split(";")[0].trim();
      if (mimeType !== "application/pdf" && mimeType !== "image/jpeg" && mimeType !== "image/png") {
        return res.status(415).json({ message: "Upload a PDF, JPG, JPEG, or PNG file." });
      }
      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        return res.status(400).json({ message: "The uploaded file is empty." });
      }

      const encodedName = req.get("X-File-Name") || "purchase-document";
      let filename = encodedName;
      try {
        filename = decodeURIComponent(encodedName);
      } catch {
        return res.status(400).json({ message: "The uploaded file name is invalid." });
      }
      filename = filename.split(/[\\/]/).pop()?.slice(0, 180) || "purchase-document";

      try {
        const extraction = await extractVendorPurchaseDocument(
          req.body,
          mimeType,
          filename,
          itemType,
        );
        return res.json(extraction);
      } catch (error: any) {
        if (error instanceof PurchaseDocumentExtractionError) {
          return res.status(error.status).json({ message: error.message });
        }
        console.error("[vendor-purchase-extraction] Extraction failed:", error?.message || error);
        return res.status(502).json({ message: "Document extraction failed. Try again." });
      }
    },
  );

  app.get("/api/vendor-purchases/:id", async (req, res) => {
    const purchase = await storage.getVendorPurchase(req.params.id);
    if (!purchase) return res.status(404).json({ message: "Purchase not found" });
    res.json(purchase);
  });

  // Convert flat purchase pricing rows [{vehicleType, warranty, price}]
  // into PPFMaster's nested format [{vehicleType, options:[{warrantyName, price}]}]
  function flatPricingToByVehicleType(flatPricing: any[]): any[] {
    const map = new Map<string, Array<{warrantyName: string; price: number}>>();
    for (const row of flatPricing) {
      if (!row.vehicleType || !row.warranty) continue;
      const vtKey = row.vehicleType.trim();
      if (!map.has(vtKey)) map.set(vtKey, []);
      map.get(vtKey)!.push({ warrantyName: row.warranty.trim(), price: Number(row.price) || 0 });
    }
    return Array.from(map.entries()).map(([vehicleType, options]) => ({ vehicleType, options }));
  }

  // Merge incoming pricingByVehicleType into existing without overwriting existing entries
  function mergePricing(existing: any[], incoming: any[]): any[] {
    const merged = existing.map(e => ({ ...e, options: [...(e.options || [])] }));
    for (const inc of incoming) {
      const existingVT = merged.find(e => e.vehicleType === inc.vehicleType);
      if (!existingVT) {
        merged.push({ ...inc });
      } else {
        for (const opt of (inc.options || [])) {
          const exists = existingVT.options.some((o: any) => o.warrantyName === opt.warrantyName);
          if (!exists) existingVT.options.push(opt);
        }
      }
    }
    return merged;
  }

  async function syncPurchaseItemsToMasters(items: any[]) {
    if (!items || !Array.isArray(items)) return;
    const [existingPPFs, existingAccessories, existingCategories] = await Promise.all([
      storage.getPPFs(),
      storage.getAccessories(),
      storage.getAccessoryCategories(),
    ]);

    const ppfByName = new Map(existingPPFs.map(p => [p.name.trim().toLowerCase(), p]));
    const categoryNames = new Set(existingCategories.map(c => c.name.trim().toLowerCase()));
    const accessoryKeys = new Set(existingAccessories.map(a => `${a.category.trim().toLowerCase()}::${a.name.trim().toLowerCase()}`));

    for (const item of items) {
      if (!item || typeof item !== "object") continue;
      const itemName = typeof item.name === "string" ? item.name.trim() : "";
      if (!itemName) continue;
      const itemType = item.itemType || "PPF";

      if (itemType === "PPF") {
        const rollName = String(item.rollName || "").trim() || `Roll ${new Date().toLocaleDateString("en-IN")}`;
        const rollStock = Number(item.quantity) || 0;
        const newRoll = { name: rollName, stock: rollStock };

        // Convert flat pricing rows to PPFMaster nested format
        const flatPricing = Array.isArray(item.ppfPricing) ? item.ppfPricing : [];
        const newPricingByVehicleType = flatPricingToByVehicleType(flatPricing);

        const itemHsnCode = (item.hsnCode || "").trim();
        const existingPPF = ppfByName.get(itemName.toLowerCase());
        if (!existingPPF) {
          const created = await storage.createPPF({
            name: itemName,
            hsnCode: itemHsnCode,
            sellCost: getItemSellCost(item),
            pricingByVehicleType: newPricingByVehicleType,
            rolls: [newRoll],
          });
          ppfByName.set(itemName.toLowerCase(), created);
        } else {
          const mergedPricing = mergePricing(existingPPF.pricingByVehicleType || [], newPricingByVehicleType);
          const updatedPPF = await storage.appendPPFRoll(
            existingPPF.id,
            existingPPF.name,
            newRoll,
            {
              hsnCode: itemHsnCode || existingPPF.hsnCode || "",
              sellCost: getItemSellCost(item),
              pricingByVehicleType: mergedPricing,
            },
          );
          if (!updatedPPF) {
            throw new Error(`Could not add roll "${rollName}" to PPF master "${itemName}"`);
          }
          ppfByName.set(itemName.toLowerCase(), updatedPPF);
        }
      } else if (itemType === "Accessory") {
        const catName = (item.categoryName || "").trim();
        if (!catName) continue;

        if (!categoryNames.has(catName.toLowerCase())) {
          await storage.createAccessoryCategory(catName);
          categoryNames.add(catName.toLowerCase());
        }

        const itemHsnCode = (item.hsnCode || "").trim();
        const purchasedQty = Number(item.quantity) || 0;
        const accKey = `${catName.toLowerCase()}::${itemName.toLowerCase()}`;
        if (!accessoryKeys.has(accKey)) {
          await storage.createAccessory({
            category: catName,
            name: itemName,
            quantity: purchasedQty,
            price: getItemSellCost(item),
            buffer: 0,
            lastPurchaseCost: getVendorItemPurchaseCost(item),
            hsnCode: itemHsnCode,
            hasDualPricing: false,
            price4Window: 0,
            price6Window: 0,
            sunfilmOptions: [],
          });
          accessoryKeys.add(accKey);
        } else {
          // Accessory already exists — add the purchased quantity to existing stock
          const existing = existingAccessories.find(
            a => a.category.trim().toLowerCase() === catName.toLowerCase() &&
                 a.name.trim().toLowerCase() === itemName.toLowerCase()
          );
          if (existing && existing.id) {
          await storage.updateAccessory(existing.id, {
            hsnCode: itemHsnCode || existing.hsnCode || "",
            price: getItemSellCost(item),
          });
          await storage.receiveAccessoryStock(existing.id, purchasedQty);
          }
        }
      }
    }
  }

  async function syncPurchaseItemPricing(items: any[]) {
    if (!Array.isArray(items)) return;
    const [accessories, ppfMasters] = await Promise.all([
      storage.getAccessories(),
      storage.getPPFs(),
    ]);
    for (const item of items) {
      const name = String(item.name || "").trim().toLowerCase();
      if (!name) continue;
      if (item?.itemType === "PPF") {
        const ppf = ppfMasters.find(entry => entry.name.trim().toLowerCase() === name);
        if (ppf?.id) {
          const itemPricing = flatPricingToByVehicleType(
            Array.isArray(item.ppfPricing) ? item.ppfPricing : [],
          );
          await storage.updatePPF(ppf.id, {
            sellCost: getItemSellCost(item),
            pricingByVehicleType: mergePricing(ppf.pricingByVehicleType || [], itemPricing),
          });
        }
        continue;
      }
      if (item?.itemType !== "Accessory") continue;
      const category = String(item.categoryName || "").trim().toLowerCase();
      const accessory = accessories.find(
        entry => entry.category.trim().toLowerCase() === category &&
          entry.name.trim().toLowerCase() === name,
      );
      if (accessory?.id) {
        await storage.updateAccessory(accessory.id, { price: getItemSellCost(item) });
      }
    }
  }

  async function syncLatestAccessoryPurchaseCosts(items: any[]) {
    const itemKeys = new Set(
      (Array.isArray(items) ? items : [])
        .filter((item) => item?.itemType === "Accessory")
        .map((item) => {
          const category = String(item.categoryName || "").trim().toLowerCase();
          const name = String(item.name || "").trim().toLowerCase();
          return category && name ? `${category}::${name}` : "";
        })
        .filter(Boolean),
    );
    if (itemKeys.size === 0) return;

    const [accessories, purchases] = await Promise.all([
      storage.getAccessories(),
      storage.getVendorPurchases(),
    ]);

    for (const accessory of accessories) {
      const key = `${accessory.category.trim().toLowerCase()}::${accessory.name.trim().toLowerCase()}`;
      if (!itemKeys.has(key) || !accessory.id) continue;

      let latestPurchaseCost = 0;
      for (const purchase of purchases) {
        const matchingItem = (purchase.items || []).find(
          (item: any) =>
            item.itemType === "Accessory" &&
            `${String(item.categoryName || "").trim().toLowerCase()}::${String(item.name || "").trim().toLowerCase()}` === key,
        );
        if (matchingItem) {
          latestPurchaseCost = getVendorItemPurchaseCost(matchingItem);
          break;
        }
      }

      await storage.updateAccessory(accessory.id, { lastPurchaseCost: latestPurchaseCost });
    }
  }

  app.post("/api/vendor-purchases", async (req, res) => {
    try {
      if (Array.isArray(req.body.items)) {
        req.body.items = req.body.items.map((item: any) => ({
          ...item,
          purchaseCost: purchaseItemSchema.shape.purchaseCost.parse(item.purchaseCost ?? 0),
          purchaseCostReference: purchaseItemSchema.shape.purchaseCostReference.parse(item.purchaseCostReference),
          supplierCostBasis: item.itemType === "PPF" ? "unitPrice" : "purchaseCost",
          sellCost: purchaseItemSchema.shape.sellCost.parse(
            item.sellCost ?? item.sellingPrice ?? item.unitPrice ?? 0,
          ),
        }));
      }
      const purchase = await storage.createVendorPurchase(req.body);
      await syncPurchaseItemsToMasters(req.body.items);
      await syncPurchaseItemPricing(req.body.items);
      await syncLatestAccessoryPurchaseCosts(req.body.items);
      res.status(201).json(purchase);
    } catch (error) {
      res.status(400).json({ message: "Invalid input" });
    }
  });

  app.patch("/api/vendor-purchases/:id", async (req, res) => {
    try {
      const original = await storage.getVendorPurchase(req.params.id);
      if (!original) return res.status(404).json({ message: "Purchase not found" });
      if (Array.isArray(req.body.items)) {
        req.body.items = req.body.items.map((item: any, index: number) => {
          const originalItem = original.items.find((old: any) =>
            String(old._id ?? old.id ?? "") === String(item._id ?? item.id ?? ""),
          ) ?? original.items[index];
          const supplierCostBasis = purchaseItemSchema.shape.supplierCostBasis.parse(item.supplierCostBasis
            ?? originalItem?.supplierCostBasis
            ?? (originalItem ? "unitPrice" : item.itemType === "PPF" ? "unitPrice" : "purchaseCost"));
          return {
            ...item,
            purchaseCost: purchaseItemSchema.shape.purchaseCost.parse(
              item.purchaseCost ?? (supplierCostBasis === "purchaseCost" ? 0 : undefined),
            ),
            purchaseCostReference: purchaseItemSchema.shape.purchaseCostReference.parse(item.purchaseCostReference),
            supplierCostBasis,
            sellCost: purchaseItemSchema.shape.sellCost.parse(
              item.sellCost ?? item.sellingPrice ?? item.unitPrice ?? 0,
            ),
          };
        });
      }
      const purchase = await storage.updateVendorPurchase(req.params.id, req.body);
      if (!purchase) return res.status(404).json({ message: "Purchase not found" });
      if (Array.isArray(req.body.items) && purchaseItemsNeedMasterSync(original.items, req.body.items)) {
        await syncPurchaseItemsToMasters(req.body.items);
      }
      if (Array.isArray(req.body.items)) {
        await syncLatestAccessoryPurchaseCosts(req.body.items);
        await syncPurchaseItemPricing(req.body.items);
      }
      res.json(purchase);
    } catch (error) {
      res.status(400).json({ message: "Invalid input" });
    }
  });

  async function reverseSyncPurchaseItems(items: any[]) {
    if (!items || !Array.isArray(items)) return;
    const [existingPPFs, existingAccessories] = await Promise.all([
      storage.getPPFs(),
      storage.getAccessories(),
    ]);

    for (const item of items) {
      if (!item.name || !item.name.trim()) continue;
      const itemName = item.name.trim();

      if (item.itemType === "PPF") {
        const existingPPF = existingPPFs.find(p => p.name.trim().toLowerCase() === itemName.toLowerCase());
        if (existingPPF && existingPPF.id) {
          const rollName = (item.rollName || "").trim();
          const updatedRolls = rollName
            ? (existingPPF.rolls || []).filter((r: any) => r.name !== rollName)
            : (existingPPF.rolls || []).slice(0, -1);
          await storage.updatePPF(existingPPF.id, { ...existingPPF, rolls: updatedRolls });
        }
      } else if (item.itemType === "Accessory") {
        const catName = (item.categoryName || "").trim();
        if (!catName) continue;
        const purchasedQty = Number(item.quantity) || 0;
        const existing = existingAccessories.find(
          a => a.category.trim().toLowerCase() === catName.toLowerCase() &&
               a.name.trim().toLowerCase() === itemName.toLowerCase()
        );
        if (existing && existing.id) {
          await storage.receiveAccessoryStock(existing.id, -purchasedQty);
        }
      }
    }
  }

  app.delete("/api/vendor-purchases/:id", async (req, res) => {
    const purchase = await storage.getVendorPurchase(req.params.id);
    if (!purchase) return res.status(404).json({ message: "Purchase not found" });
    try {
      await reverseSyncPurchaseItems(purchase.items as any[]);
    } catch (err) {
      console.error("[DELETE PURCHASE] reverseSyncPurchaseItems error:", err);
    }
    const success = await storage.deleteVendorPurchase(req.params.id);
    if (!success) return res.status(404).json({ message: "Purchase not found" });
    try {
      await syncLatestAccessoryPurchaseCosts(purchase.items as any[]);
    } catch (err) {
      console.error("[DELETE PURCHASE] accessory purchase-cost refresh error:", err);
    }
    res.json({ message: "Purchase deleted" });
  });

  // Expense Routes
  app.get("/api/expenses", async (req, res) => {
    if (!(req.session as any).userId) return res.sendStatus(401);
    const expenses = await storage.getExpenses();
    res.json(expenses);
  });

  app.post("/api/expenses", async (req, res) => {
    if (!(req.session as any).userId) return res.sendStatus(401);
    try {
      const input = insertExpenseSchema.parse(req.body);
      const expense = await storage.createExpense(input);
      res.status(201).json(expense);
    } catch (error: any) {
      res.status(400).json({ message: error instanceof z.ZodError ? error.issues[0]?.message : error.message || "Invalid input" });
    }
  });

  app.patch("/api/expenses/:id", async (req, res) => {
    if (!(req.session as any).userId) return res.sendStatus(401);
    try {
      const input = insertExpenseSchema.partial().parse(req.body);
      const expense = await storage.updateExpense(req.params.id, input);
      if (!expense) return res.status(404).json({ message: "Expense not found" });
      res.json(expense);
    } catch (error: any) {
      res.status(400).json({ message: error instanceof z.ZodError ? error.issues[0]?.message : error.message || "Invalid input" });
    }
  });

  app.delete("/api/expenses/:id", async (req, res) => {
    if (!(req.session as any).userId) return res.sendStatus(401);
    const success = await storage.deleteExpense(req.params.id);
    if (!success) return res.status(404).json({ message: "Expense not found" });
    res.json({ message: "Expense deleted" });
  });

  // ── Warranty Items (auto-populated from invoices and job cards) ───────────
  app.get("/api/warranty-items", async (req, res) => {
    if (!(req.session as any).userId) return res.sendStatus(401);
    try {
      const items = await storage.getWarrantyItems();
      res.json(items);
    } catch (e: any) {
      res.status(500).json({ message: e.message });
    }
  });

  app.get("/api/ppf-inspection-reminders", async (req, res) => {
    if (!(req.session as any).userId) return res.sendStatus(401);
    try {
      await storage.syncPpfInspectionReminders(getTodayInKolkata());
      res.json(await storage.getPpfInspectionReminders());
    } catch (error: any) {
      res.status(500).json({ message: error?.message || "Unable to load PPF inspection reminders." });
    }
  });

  app.get("/api/webhooks/whatsapp", (req, res) => {
    const expectedToken = String(process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN || "").trim();
    const mode = req.query["hub.mode"];
    const suppliedToken = req.query["hub.verify_token"];
    const challenge = req.query["hub.challenge"];
    if (!expectedToken) return res.sendStatus(503);
    if (
      mode === "subscribe" &&
      typeof suppliedToken === "string" &&
      typeof challenge === "string" &&
      secureTextEquals(suppliedToken, expectedToken)
    ) {
      return res.status(200).type("text/plain").send(challenge);
    }
    return res.sendStatus(403);
  });

  app.post("/api/webhooks/whatsapp", async (req, res) => {
    if (!String(process.env.WHATSAPP_APP_SECRET || "").trim()) {
      return res.sendStatus(503);
    }
    if (!hasValidWhatsAppWebhookSignature(req)) return res.sendStatus(401);

    try {
      const entries = Array.isArray(req.body?.entry) ? req.body.entry : [];
      for (const entry of entries) {
        const changes = Array.isArray(entry?.changes) ? entry.changes : [];
        for (const change of changes) {
          if (change?.field !== "messages") continue;
          const value = change?.value || {};
          const statuses = Array.isArray(value.statuses) ? value.statuses : [];
          for (const statusUpdate of statuses) {
            const messageId = String(statusUpdate?.id || "");
            const status = String(statusUpdate?.status || "").toLowerCase();
            if (!messageId || !["sent", "delivered", "read", "failed"].includes(status)) continue;

            const seconds = Number(statusUpdate?.timestamp);
            const timestamp = Number.isFinite(seconds) && seconds > 0
              ? new Date(seconds * 1000).toISOString()
              : new Date().toISOString();
            const errors = Array.isArray(statusUpdate?.errors) ? statusUpdate.errors : [];
            const failureReason = errors.map((error: any) => {
              const code = error?.code ? `(${error.code}) ` : "";
              const detail = error?.title || error?.message || error?.error_data?.details || "";
              return `${code}${detail}`.trim();
            }).filter(Boolean).join("; ");

            await storage.updatePpfInspectionDelivery(
              messageId,
              status,
              timestamp,
              failureReason,
            );
          }
        }
      }
      return res.sendStatus(200);
    } catch (error: any) {
      console.error("[PPF INSPECTION] WhatsApp webhook processing failed:", error?.message || error);
      return res.sendStatus(500);
    }
  });

  app.post("/api/ppf-inspection-reminders/:id/send-now", async (req, res) => {
    if (!(req.session as any).userId) return res.sendStatus(401);
    try {
      const claim = await storage.claimPpfInspectionReminderForManualSend(
        req.params.id,
        req.body?.confirmPossibleDuplicate === true,
        getTodayInKolkata(),
        req.body?.confirmManualOverride === true,
      );
      if (claim.reason === "not_found") return res.status(404).json({ message: "Reminder not found." });
      if (claim.reason === "already_sending") {
        return res.status(409).json({ message: "This reminder is already sending." });
      }
      if (claim.reason === "not_ready") {
        return res.status(409).json({ message: "A completed job card with a PPF or complimentary PPF item is required." });
      }
      if (claim.reason === "not_due") {
        return res.status(409).json({ message: "This reminder can only be sent on or after its five-day due date." });
      }
      if (claim.reason === "invalid_phone") {
        return res.status(400).json({ message: "Customer phone number is invalid for WhatsApp." });
      }
      if (claim.reason === "confirmation_required") {
        return res.status(409).json({
          code: "CONFIRM_DUPLICATE_RISK",
          message: "Meta accepted an earlier WhatsApp message. Resending could create a duplicate.",
        });
      }
      if (!claim.reminder) {
        return res.status(409).json({ message: "Reminder status changed. Refresh and try again." });
      }

      try {
        const result = await sendPpfInspectionTemplateMessage(
          claim.reminder.customerName,
          claim.reminder.customerPhone,
        );
        const updated = await storage.markPpfInspectionReminderSent(req.params.id, result.messageId);
        return res.json(updated || claim.reminder);
      } catch (error: any) {
        const reason = error?.message || "WhatsApp rejected the PPF inspection template message.";
        const updated = await storage.markPpfInspectionReminderFailed(req.params.id, reason);
        console.error("[PPF INSPECTION] Manual WhatsApp send failed:", {
          reminderId: req.params.id,
          reason,
        });
        return res.status(502).json({ message: reason, reminder: updated });
      }
    } catch (error: any) {
      return res.status(500).json({
        message: error?.message || "Unable to send the PPF inspection message.",
      });
    }
  });

  app.post("/api/ppf-inspection-reminders/:id/send-catch-up", async (req, res) => {
    if (!(req.session as any).userId) return res.sendStatus(401);
    try {
      const queued = await storage.queuePpfInspectionCatchUp(req.params.id, getTodayInKolkata());
      if (!queued) {
        return res.status(409).json({
          message: "Catch-up send requires a past-due reminder.",
        });
      }
      await runPpfInspectionReminderCycle();
      const latest = (await storage.getPpfInspectionReminders()).find(item => item.id === req.params.id);
      res.json(latest || queued);
    } catch (error: any) {
      res.status(500).json({ message: error?.message || "Unable to send the PPF catch-up message." });
    }
  });

  // ── Warranty Follow-up Routes ─────────────────────────────────────────────
  app.get("/api/warranty-followups", async (req, res) => {
    if (!(req.session as any).userId) return res.sendStatus(401);
    const docs = await storage.getWarrantyFollowUps();
    res.json(docs);
  });

  app.get("/api/warranty-followups/:id", async (req, res) => {
    if (!(req.session as any).userId) return res.sendStatus(401);
    const doc = await storage.getWarrantyFollowUp(req.params.id);
    if (!doc) return res.status(404).json({ message: "Not found" });
    res.json(doc);
  });

  app.post("/api/warranty-followups", async (req, res) => {
    if (!(req.session as any).userId) return res.sendStatus(401);
    try {
      const doc = await storage.createWarrantyFollowUp(req.body);
      res.status(201).json(doc);
    } catch (e: any) {
      res.status(400).json({ message: e.message || "Invalid input" });
    }
  });

  app.patch("/api/warranty-followups/:id", async (req, res) => {
    if (!(req.session as any).userId) return res.sendStatus(401);
    const doc = await storage.updateWarrantyFollowUp(req.params.id, req.body);
    if (!doc) return res.status(404).json({ message: "Not found" });
    res.json(doc);
  });

  app.delete("/api/warranty-followups/:id", async (req, res) => {
    if (!(req.session as any).userId) return res.sendStatus(401);
    const ok = await storage.deleteWarrantyFollowUp(req.params.id);
    if (!ok) return res.status(404).json({ message: "Not found" });
    res.json({ message: "Deleted" });
  });

  // Migration: Convert existing AG/AGNX invoice numbers to financial-year format
  app.post("/api/admin/migrate-invoice-numbers", async (req, res) => {
    if (!(req.session as any).userId) return res.sendStatus(401);
    try {
      const updated = await migrateInvoicesToFinancialYearFormat();
      res.json({ message: `Migration complete. ${updated} AG/AGNX invoices updated.` });
    } catch (e: any) {
      res.status(500).json({ message: e.message || "Migration failed" });
    }
  });

  // ── Resell Orders ────────────────────────────────────────────────────────────
  app.get("/api/resell", async (req, res) => {
    try {
      const orders = await storage.getResellOrders();
      res.json(orders);
    } catch (e: any) {
      res.status(500).json({ message: e.message });
    }
  });

  app.post("/api/resell", async (req, res) => {
    let appliedStockChanges: ResellStockChange[] = [];
    try {
      const parsed = resellOrderSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.issues[0]?.message || "Invalid resell sale details" });
      }
      const sale = parsed.data;
      validateResellSale(sale);

      const gstPercentage = sale.gstType === "None" ? 0 : Number(sale.gstPercentage) || 0;
      const gstAmount = Math.round(sale.totalAmount * gstPercentage / 100);
      const normalizedSale: ResellOrder = {
        ...sale,
        gstPercentage,
        gstAmount,
        grandTotal: sale.totalAmount + gstAmount,
      };

      appliedStockChanges = await applyResellStockChanges(getResellStockChanges(null, normalizedSale));

      const previousInvoices = await ResellOrderModel.find({ invoiceNo: /^RS-\d+$/ }).select("invoiceNo").lean();
      const highestInvoiceNumber = previousInvoices.reduce((highest, order) => {
        const number = Number(String(order.invoiceNo).replace(/^RS-/, ""));
        return Number.isFinite(number) ? Math.max(highest, number) : highest;
      }, 0);
      const invoiceNo = `RS-${String(highestInvoiceNumber + 1).padStart(4, "0")}`;
      const order = await storage.createResellOrder({ ...normalizedSale, invoiceNo });
      appliedStockChanges = [];
      res.status(201).json(order);
    } catch (e: any) {
      if (appliedStockChanges.length) {
        try {
          await rollbackResellStockChanges(appliedStockChanges);
        } catch (rollbackError) {
          console.error("Failed to restore inventory after resell sale creation failed", rollbackError);
          return res.status(500).json({ message: "The sale could not be saved and inventory could not be restored. Please contact an administrator before retrying." });
        }
      }
      const status = e instanceof ResellRequestError ? e.status : 500;
      res.status(status).json({ message: e.message || "Failed to create resell sale" });
    }
  });

  app.patch("/api/resell/:id", async (req, res) => {
    let appliedStockChanges: ResellStockChange[] = [];
    try {
      const existingDoc = await ResellOrderModel.findById(req.params.id);
      if (!existingDoc) return res.status(404).json({ message: "Resell order not found" });

      const existing = { ...existingDoc.toObject(), id: existingDoc._id.toString() } as ResellOrder;
      const merged = {
        ...existing,
        ...req.body,
        id: existing.id,
        createdAt: existing.createdAt,
        invoiceNo: existing.invoiceNo,
        itemType: existing.itemType,
        accessoryId: existing.accessoryId,
        accessoryName: existing.accessoryName,
        accessoryCategory: existing.accessoryCategory,
        ppfBrandId: existing.ppfBrandId,
        ppfBrandName: existing.ppfBrandName,
        ppfRollId: existing.ppfRollId,
        ppfRollName: existing.ppfRollName,
      };
      const parsed = resellOrderSchema.safeParse(merged);
      if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.issues[0]?.message || "Invalid resell sale details" });
      }
      const updatedSale: ResellOrder = parsed.data;
      validateResellSale(updatedSale);
      appliedStockChanges = await applyResellStockChanges(getResellStockChanges(existing, updatedSale));

      const gstPercentage = updatedSale.gstType === "None" ? 0 : Number(updatedSale.gstPercentage) || 0;
      const gstAmount = Math.round(updatedSale.totalAmount * gstPercentage / 100);
      const { id: _id, createdAt: _createdAt, ...updates } = {
        ...updatedSale,
        gstPercentage,
        gstAmount,
        grandTotal: updatedSale.totalAmount + gstAmount,
      };
      const order = await storage.updateResellOrder(req.params.id, updates);
      if (!order) throw new ResellRequestError("Resell order not found", 404);
      appliedStockChanges = [];
      res.json(order);
    } catch (e: any) {
      if (appliedStockChanges.length) {
        try {
          await rollbackResellStockChanges(appliedStockChanges);
        } catch (rollbackError) {
          console.error("Failed to restore inventory after resell sale update failed", rollbackError);
          return res.status(500).json({ message: "The sale could not be updated and inventory could not be restored. Please contact an administrator before retrying." });
        }
      }
      const status = e instanceof ResellRequestError ? e.status : 500;
      res.status(status).json({ message: e.message || "Failed to update resell sale" });
    }
  });

  app.delete("/api/resell/:id", async (req, res) => {
    let appliedStockChanges: ResellStockChange[] = [];
    try {
      const existingDoc = await ResellOrderModel.findById(req.params.id);
      if (!existingDoc) return res.status(404).json({ message: "Resell order not found" });
      const order = { ...existingDoc.toObject(), id: existingDoc._id.toString() } as ResellOrder;
      appliedStockChanges = await applyResellStockChanges(getResellStockChanges(order, null));
      const ok = await storage.deleteResellOrder(req.params.id);
      if (!ok) throw new ResellRequestError("Resell order not found", 404);
      appliedStockChanges = [];
      res.json({ message: "Deleted" });
    } catch (e: any) {
      if (appliedStockChanges.length) {
        try {
          await rollbackResellStockChanges(appliedStockChanges);
        } catch (rollbackError) {
          console.error("Failed to restore inventory after resell sale deletion failed", rollbackError);
          return res.status(500).json({ message: "The sale could not be deleted and inventory could not be returned. Please contact an administrator before retrying." });
        }
      }
      const status = e instanceof ResellRequestError ? e.status : 500;
      res.status(status).json({ message: e.message || "Failed to delete resell sale" });
    }
  });

  // ── WhatsApp Inquiries ────────────────────────────────────────────────────

  app.get("/api/whatsapp-inquiries", async (req, res) => {
    if (!(req.session as any).userId) return res.sendStatus(401);
    try {
      const items = await storage.getWhatsAppInquiries();
      res.json(items);
    } catch (e: any) {
      res.status(500).json({ message: e.message });
    }
  });

  app.get("/api/whatsapp-inquiries/:id", async (req, res) => {
    if (!(req.session as any).userId) return res.sendStatus(401);
    try {
      const item = await storage.getWhatsAppInquiry(req.params.id);
      if (!item) return res.status(404).json({ message: "Not found" });
      res.json(item);
    } catch (e: any) {
      res.status(400).json({ message: e.message });
    }
  });

  app.post("/api/whatsapp-inquiries", async (req, res) => {
    if (!(req.session as any).userId) return res.sendStatus(401);
    try {
      const input = insertWhatsAppInquirySchema.parse(req.body);
      const item = await storage.createWhatsAppInquiry(input);
      res.status(201).json(item);
    } catch (e: any) {
      res.status(400).json({ message: e instanceof z.ZodError ? e.issues[0]?.message : e.message });
    }
  });

  app.patch("/api/whatsapp-inquiries/:id", async (req, res) => {
    if (!(req.session as any).userId) return res.sendStatus(401);
    try {
      const input = whatsappInquirySchema.omit({ id: true, createdAt: true, updatedAt: true }).partial().parse(req.body);
      const item = await storage.updateWhatsAppInquiry(req.params.id, input);
      if (!item) return res.status(404).json({ message: "Not found" });
      res.json(item);
    } catch (e: any) {
      res.status(400).json({ message: e instanceof z.ZodError ? e.issues[0]?.message : e.message });
    }
  });

  app.delete("/api/whatsapp-inquiries/:id", async (req, res) => {
    if (!(req.session as any).userId) return res.sendStatus(401);
    try {
      const ok = await storage.deleteWhatsAppInquiry(req.params.id);
      if (!ok) return res.status(404).json({ message: "Not found" });
      res.json({ message: "Deleted" });
    } catch (e: any) {
      res.status(500).json({ message: e.message });
    }
  });

  // Seed default user if not exists
  if (mongoose.connection.readyState === 1) {
    const defaultEmail = "abhishek@autogamma.in";
    const existing = await storage.getUserByEmail(defaultEmail);
    if (!existing) {
      if (await createSeedUserIfPossible(defaultEmail, "Abhishek@132231")) {
        console.log("Seeded default user:", defaultEmail);
      }
    }

    if (process.env.NODE_ENV === "development") {
      const demoEmail = "demo@autogamma.com";
      const demoUser = await storage.getUserByEmail(demoEmail);
      let demoUserCreated = false;
      if (!demoUser) {
        demoUserCreated = await createSeedUserIfPossible(demoEmail, "Demo@123456");
        if (demoUserCreated) console.log("Seeded demo user:", demoEmail);
      }

      if (demoUser || demoUserCreated) {
        let demoEmployee = (await storage.getTechnicians()).find(
          (technician) => technician.name === "Demo Employee",
        );
        if (!demoEmployee) {
          demoEmployee = await storage.createTechnician({
            name: "Demo Employee",
            specialty: "Workshop",
            phone: "9999999999",
            status: "active",
            monthlySalary: 30000,
            joiningDate: "2025-01-15",
          });
        }
        // Seed the demo loan only during the initial demo-user setup. If a user
        // deletes it later, it must not be recreated on the next API refresh.
        if (demoUserCreated && demoEmployee.id) {
          const demoLoan = await storage.createEmployeeLoan({
            employeeId: demoEmployee.id,
            amount: 50000,
            monthlyRepayment: 5000,
            loanDate: "2026-08-01",
            firstRepaymentDate: "2026-09-01",
            notes: "Development demo loan",
          });
          await storage.addLoanRepayment(demoLoan.id!, {
            amount: 5000,
            date: "2026-09-01",
            notes: "Demo repayment",
          });
        }
      } else {
        console.warn("[startup] Skipping development demo data because the demo account was not created.");
      }
    }
  } else {
    console.warn("MongoDB not connected, skipping seed.");
  }

  return httpServer;
}
