---
name: Purchase file intake scope
description: Preserve the purchase file picker without processing documents unless the user asks.
---

Keep the PPF/Accessory selector and one-file picker on new purchases. When extraction is enabled, make exactly one OpenAI Responses API request per upload, with no automatic retries; use the selected type to request only its relevant structured fields. Use the server-side `OPENAI_API_KEY` Replit Secret. Do not add browser OCR, save source documents, expose the key in Settings, or change purchase/payment calculations.

**Why:** The user asked to defer ChatGPT integration until explicitly requested, approved OpenAI document extraction with the key stored as a secret, and requested one efficient API request per uploaded file.

**How to apply:** Treat extraction as prefill only. Keep uncertain fields empty for manual entry, preserve Master sale prices, and never infer payment status or records.
