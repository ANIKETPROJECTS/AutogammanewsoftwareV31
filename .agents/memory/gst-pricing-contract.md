---
name: GST pricing contract
description: Business rule for GST-inclusive and GST-exclusive job-card and invoice totals.
---

For Auto Gamma invoices, use paise-based invoice math. An invoice-wide discount is allocated proportionally by line gross amount, with the final eligible line absorbing the remainder; line discounts are applied too. Exclusive GST is added to taxable value. Inclusive GST is extracted from each discounted line, with line-rounding reconciled to the invoice-level taxable total so the invoice total balances and CGST equals SGST. Save the calculated taxable value, component taxes, rate, mode, and grand total with the invoice. Existing invoices without a mode default to `exclusive`.

New job cards and quotation conversions default to 18% GST in exclusive mode (9% CGST + 9% SGST) for the Auto Gamma portion. Preserve saved GST values on existing job cards; do not retroactively recalculate historical invoices or payments.

**Why:** The user states Auto Gamma invoices are taxable and wants the 18% rate present by default when staff forget to enter it.

**How to apply:** Keep the 18% exclusive default on new documents and in missing-rate schema defaults. Leave existing stored zero rates unchanged unless the user explicitly requests a historical correction.

**Why:** The user corrected the earlier inclusive-GST convention because the printed invoice showed GST amounts that did not add up to its grand total. Their acceptance examples require ₹850 inclusive of 18% GST to contain ₹720.34 taxable value and ₹64.83 each for CGST and SGST.

**How to apply:** Use the shared invoice calculator for Auto Gamma invoice creation/updates, preview, PDF, thermal receipt, WhatsApp PDF, and stored totals. For either GST mode, label the first summary row only “Subtotal”; do not add an inclusive-GST subtitle or explanatory note. Keep AGNX invoices free of GST wording and preserve unrelated POS/vendor/resell rules unless explicitly requested.

AGNX invoices must not mention GST, including “GST included” or other tax wording, when a bill is split between Auto Gamma and AGNX. Auto Gamma retains its GST behavior; AGNX has no GST.

**Why:** The user explicitly requires the AGNX portion of a split bill to have no GST wording while Auto Gamma displays its GST normally.

**How to apply:** Apply this separation to new and edited split invoices and all invoice outputs. Older AGNX records may inherit an inclusive mode from the parent job; do not use that mode as permission to display GST.