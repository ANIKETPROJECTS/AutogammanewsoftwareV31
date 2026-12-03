---
name: Payment method naming
description: Shared payment labels and legacy UPI data handling across the app.
---

Use `UPI / GPay` instead of standalone `UPI` in payment selectors. Keep standalone `GPay` as a separate option unless the user asks to consolidate it too. Normalize existing standalone UPI payment values in all records that track a payment method.

**Why:** The user requested replacing the UPI option with UPI / GPay and moving previous UPI records to the combined label.

**How to apply:** Update the shared option list, normalize old stored values idempotently, and use the same canonicalization for new and edited payment data across modules.
