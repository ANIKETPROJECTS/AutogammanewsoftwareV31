---
name: Purchase file intake scope
description: Preserve the purchase file picker without processing documents unless the user asks.
---

Keep the PPF/Accessory selector and one-file picker on new purchases. When extraction is enabled, make exactly one OpenAI Responses API request per upload, with no automatic retries; use the selected type to request only its relevant structured fields. Use the server-side `OPENAI_API_KEY` Replit Secret. Do not add browser OCR, save source documents, expose the key in Settings, or change purchase/payment calculations.

**Why:** The user asked to defer ChatGPT integration until explicitly requested, approved OpenAI document extraction with the key stored as a secret, and requested one efficient API request per uploaded file.

**How to apply:** Treat extraction as prefill only. Keep uncertain fields empty for manual entry, preserve Master sale prices, and never infer payment status or records.

Pass compact purchase-form field definitions to OpenAI, not historical purchase records. Reconcile GST locally from the current document's item subtotal, taxable base, tax total, and grand total; return no GST mode when those figures conflict or are incomplete.

**Why:** Historical purchases contain business-sensitive data and are too sparse to determine a supplier invoice's tax treatment; the current invoice and the form's arithmetic are the authoritative evidence.

**How to apply:** Use existing Master data for exact local name/category matching. Never add prior purchase rows to the model prompt just to supply examples.

Keep image detail high for photographed invoices with small table text; reduce prompt/schema and model-only JSON key overhead before lowering image fidelity.

**Why:** The sample invoices have dense small print, so low-detail vision could reduce item and tax accuracy even if it lowers input-token usage.

**How to apply:** Keep the app's public extraction response unchanged, and measure future cost from a user's normal one-time upload rather than sending extra live test requests.
