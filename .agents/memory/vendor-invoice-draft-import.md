---
name: Purchase file intake scope
description: Preserve the purchase file picker without processing documents unless the user asks.
---

Keep the PPF/Accessory selector and one-file picker on new purchases. When the user explicitly requests extraction, send the selected file to OpenAI using the server-side `OPENAI_API_KEY` Replit Secret and return only structured draft fields. Do not add browser OCR, save source documents, expose the key in Settings, or change purchase/payment calculations.

**Why:** The user asked to defer ChatGPT integration until explicitly requested, then approved OpenAI document extraction with the key stored as a secret.

**How to apply:** Treat extraction as prefill only. Keep uncertain fields empty for manual entry, preserve Master sale prices, and never infer payment status or records.
