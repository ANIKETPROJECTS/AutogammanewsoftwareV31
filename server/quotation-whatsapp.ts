export const QUOTATION_WHATSAPP_TEMPLATE_NAME = "quotation_message";

export const QUOTATION_WHATSAPP_TEMPLATE_BODY = [
  "Hi {{1}}! 👋",
  "",
  "Thank you for considering *AUTO GAMMA* for your vehicle!",
  "",
  "Please find your *Quotation* attached for your reference. Kindly review the details and feel free to connect with us for any queries or clarifications.",
  "",
  "⭐ *We’d love to hear your feedback!*",
  "Please take a moment to share your experience with us:",
  "https://g.page/r/CTZwMy1Ct5JZEBE/review",
  "",
  "Do follow us on Instagram:",
  "https://www.instagram.com/auto_gamma_/",
  "",
  "For any further assistance, feel free to connect with us.",
  "",
  "📲 *+91 9226882024*",
  "",
  "*Thank you for choosing AutoGamma!*",
].join("\n");

export function getQuotationWhatsAppFirstName(customerName: string): string {
  return String(customerName || "").trim().split(/\s+/)[0] || "Customer";
}

export function isQuotationWhatsAppTemplateBody(body: string): boolean {
  return String(body || "").replace(/\r\n/g, "\n").trim() === QUOTATION_WHATSAPP_TEMPLATE_BODY;
}
