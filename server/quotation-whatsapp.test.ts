import assert from "node:assert/strict";
import test from "node:test";
import {
  getQuotationWhatsAppFirstName,
  isQuotationWhatsAppTemplateBody,
  QUOTATION_WHATSAPP_TEMPLATE_BODY,
  QUOTATION_WHATSAPP_TEMPLATE_NAME,
} from "./quotation-whatsapp";

test("quotation WhatsApp copy matches the requested approved-template body", () => {
  assert.equal(QUOTATION_WHATSAPP_TEMPLATE_NAME, "quotation_message");
  assert.equal(isQuotationWhatsAppTemplateBody(QUOTATION_WHATSAPP_TEMPLATE_BODY), true);
  assert.equal(
    isQuotationWhatsAppTemplateBody(`${QUOTATION_WHATSAPP_TEMPLATE_BODY}\r\n`),
    true,
  );
  assert.equal(
    isQuotationWhatsAppTemplateBody(QUOTATION_WHATSAPP_TEMPLATE_BODY.replace("Quotation", "Invoice")),
    false,
  );
});

test("quotation template greeting uses the customer's first name", () => {
  assert.equal(getQuotationWhatsAppFirstName("Asha Nair"), "Asha");
  assert.equal(getQuotationWhatsAppFirstName("  "), "Customer");
});
