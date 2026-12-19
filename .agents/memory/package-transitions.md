---
name: Package transition safeguards
description: Preserve existing subscriptions and treat Basic pricing as explicitly assigned tenant capacity.
---

Do not silently convert existing subscriptions when introducing a new pricing catalog. Retain their provider binding and funded access; hide obsolete packages from new purchase choices until a verified replacement flow exists.

**Why:** Existing provider subscriptions may still renew. A new price shown in the app is not a change to the customer's payment agreement, and canceling access does not cancel billing.

**How to apply:** New catalog purchases must remain unavailable until the provider products, currency, interval and price match. Owner package assignments are complimentary, not proof of payment.

For Basic, treat the billed or explicitly assigned number of tenant places as capacity. Never increase recurring charges merely because a landlord adds a tenant.

**Why:** Per-tenant pricing must remain transparent, especially for annual purchases. Adding a tenant must not create an unapproved payment.

**How to apply:** Enforce the existing allowance server-side; require a deliberate subscription quantity change before expanding paid capacity.

## Approved Basic capacity range

Basic supports each capacity from 1 through 9 tenants at ₹10 per tenant/month
or ₹120 per tenant/year before explicitly approved annual discounts. Native store setup uses a separate monthly and yearly
subscription product for each capacity, not automatic usage-based charges.

**Why:** The user approved the 1–9 range after reviewing the product count and
the comparison with Plus at ₹99/month for up to 10 tenants.

**How to apply:** Offer all integer capacities 1–9; do not extend Basic beyond
9 without approval. Preserve Plus and Portfolio limits and require explicit
store purchase confirmation when changing paid capacity. This is an approved
business rule, not evidence that all store products or app enforcement exist.

## Approved Apple Basic annual prices

- Basic 6 tenants: ₹719/year.
- Basic 7 tenants: ₹839/year.
- Basic 8 tenants: ₹959/year.
- Basic 9 tenants: ₹1,079/year.

**Why:** The user explicitly asked to remember these exact prices. The six-tenant
price supersedes the earlier ₹699 approval.

**How to apply:** Use these as the intended regular recurring Apple annual
prices. Leave monthly prices unchanged. Do not revert to earlier suggestions
or apply these exceptions to other capacities or stores without approval.
Verify saved store metadata separately; this instruction is not proof that the
prices have been configured.
