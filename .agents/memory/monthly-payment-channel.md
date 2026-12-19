---
name: Monthly payment channel
description: The user's current choice of native store billing, superseding the earlier gateway preference.
---

The user now wants native in-app purchases through Apple and Google, using fresh
individual Apple Developer and personal Google Play developer accounts.
This supersedes the earlier “UPI or browser payments” preference for this setup.

**Why:** The user explicitly asked to set up in-app purchases and requested
step-by-step guidance for their fresh store accounts.

**How to apply:** Guide store agreements, payouts, products and sandbox testing
before enabling live store billing. Do not substitute USD prices for the user's
final INR pricing or treat RevenueCat Test Store purchases as real store billing.

The native purchase implementation must use direct Apple/Google in-app
purchases through `expo-iap`, not RevenueCat. Preserve the registered iOS and
Android identifiers when preparing a sandbox build.

**Why:** The owner explicitly selected this implementation and prohibited
identifier changes. An older queued task description still named RevenueCat;
that saved scope must not override the owner's current instruction.

**How to apply:** Do not replace the payment provider during build preparation.
Use an isolated backend/authentication environment and a separate landlord test
account for sandbox transactions. Keep live billing disabled. Catalog checks,
API-key authentication and mocked tests are not real purchase verification.

## Exact Basic unit prices

Do not substitute rounded store prices for Basic's ₹10 per tenant per month or
₹120 per tenant per year without explicit approval.

**Why:** The owner confirmed that Apple offered and they selected the exact ₹10
and ₹120 prices for the one-tenant products; common alternative price points
are not a reason to change the agreed pricing.

**How to apply:** Preserve these exact intended INR prices while obtaining live
display prices from store metadata. Additional capacity prices must be checked
separately; the one-tenant confirmation does not verify them.
Check [approved package exceptions](package-transitions.md) for authorised
capacity-specific annual discounts.

## BillDesk sequencing

Prepare builds and submit the app first; provide BillDesk with the real Google
Play listing link once it is available rather than requiring a public listing
before build preparation.

**Why:** The user explicitly chose this sequence because the app is not yet
published and BillDesk's onboarding form asks for its Play listing.

**How to apply:** Do not block build preparation solely on this listing-dependent
step. This does not waive other release requirements or authorise international
paid sales before required cross-border verification.
