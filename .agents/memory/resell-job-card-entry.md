---
name: Resell entry from Job Cards
description: Reseller-sale workflow, pricing references, and inventory behavior.
---

The user wants new reseller sales started from the Job Card flow with a Reseller Sale toggle. The resale form has no vehicle, services, labor, or painting/denting fields and keeps reseller contact details, GST, payment, invoice, and stock behavior. Keep the existing Resell records/history available.

Accessory resale defaults to the current Master sale price and allows a sale-specific override without changing the Master. PPF resale displays Master Sell Cost per sqft as a reference and uses a custom total for the sale; invoice rate is derived from that total and recorded sqft.

**Why:** The owner wants a single creation entry point without losing the existing reseller invoice and inventory workflows.

**How to apply:** Reuse the existing Resell order and inventory flow from the Job Card toggle. Deduct accessory units and exact PPF roll sqft using existing stock adjustments; keep the sale-specific price separate from Master pricing.
