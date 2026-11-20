---
name: MongoDB seed account index
description: Startup seed behavior when an external users collection has a unique mobile-number index
---

The connected MongoDB `users` collection can have a unique `mobileNumber` index even though the app's user model and seed accounts do not include mobile numbers. Multiple seed accounts without that field can therefore fail with a duplicate-key error for `mobileNumber: null`.

**Why:** The startup crash came from an index present in the external database but absent from the app's Mongoose schema.

**How to apply:** Treat optional seed-account creation as non-fatal for this specific unique-index conflict, and do not drop or alter the external index without explicit authorization.
