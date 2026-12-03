---
name: Invoice financial-year numbering
description: Invoice ID format and migration rule for Auto Gamma and AGNX.
---

Auto Gamma (`AG`) and AGNX invoice numbers use `PREFIX-FY-YYYY-MM-SEQ`, for example `AG-2026-27-11-037`. The financial year runs from April through March. Existing monthly numbers retain their month and sequence when migrated; legacy daily numbers receive the next unused sequence for that business and month. Resell and quotation numbers remain separate.

**Why:** The user requested the financial-year format for both existing and new AG/AGNX invoices.

**How to apply:** Determine the financial year from the invoice date: dates in April–December use the current calendar year as the start; January–March use the previous year. Apply the same format and sequence scope to every invoice creation path and keep the migration idempotent.
