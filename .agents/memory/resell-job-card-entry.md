---
name: Resell entry from Job Cards
description: Reseller-sale workflow, pricing references, and inventory behavior.
---

The user wants new reseller sales started from the Job Card flow with a Reseller Sale toggle. In that flow, use the same Job Card card layout, beginning with reseller customer details; do not show the standalone Resell form UI. The sale has no vehicle, services, labor, or painting/denting fields and keeps reseller contact details, GST, payment, invoice, and stock behavior. Keep the existing Resell records/history available.

In the Job Card reseller flow, accessory pricing shows the Master total for the chosen quantity and accepts one custom customer total for all units; derive the stored per-unit rate from that total without changing Master pricing. PPF resale displays Master Sell Cost per sqft as a reference and uses a custom total for the sale; invoice rate is derived from that total and recorded sqft.

**Why:** The owner wants a single creation entry point, a familiar Job Card interface, and no loss of existing reseller invoice and inventory workflows.

**How to apply:** Match the Job Card card styling and section structure in the embedded flow, starting with reseller details. Reuse the existing Resell order and inventory flow; deduct accessory units and exact PPF roll sqft, and keep sale-specific prices separate from Master pricing.
