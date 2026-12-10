---
name: Purchase file intake scope
description: Preserve the purchase file picker without processing documents unless the user asks.
---

Keep the PPF/Accessory selector and one-file picker on new purchases. Do not run browser OCR, send files to an AI provider, save source documents, or add API-key settings unless the user explicitly asks for that work.

**Why:** The user explicitly asked to remove the OCR implementation now and defer the ChatGPT API integration until they request it.

**How to apply:** A selected file may be shown in the form, but it must not be processed or saved during this interim state.
