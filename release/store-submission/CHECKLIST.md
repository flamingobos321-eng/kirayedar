# My Kirayedar — App Store and Google Play submission pack

**Status: draft store materials, not ready for submission.**
Prepared for the existing app; no new native app, store entry, build or
submission is created by this pack.

## Included

- Copy-ready English app name, App Store subtitle/keywords/description and
  Google Play short/full descriptions.
- Store icon derivatives from the existing approved app icon, plus a Google
  Play feature graphic. These do not replace the app's source assets.
- Privacy/deletion worksheet, review checklist and screenshot capture brief.
- Final pricing reference. It is not configured billing or proof that a store
  accepts every intended INR price point.

## Current launch blockers

1. The backend is published but customer access remains recovery-restricted.
   Its process-alive endpoint is not proof that the app is usable by reviewers.
2. The first deployment copied development records to production. Build logs
   confirm the transfer, despite the owner reporting not selecting it.
   Preserve those records until authorised cleanup review. Do not reset or
   erase production, financial records or provider subscriptions from this pack.
3. Independent recovery location is configured; production-runtime permissions,
   database-bound clearance and provider backup/expiry evidence remain required.
4. The category-specific financial-retention configuration is disabled pending
   complete adviser-approved fields, periods, triggers and legal bases.
5. Direct `expo-iap` purchase verification, entitlements and restoration remain
   unfinished. Whop and RevenueCat are removed; do not restore their wiring.
6. Confirm both final registered identifiers, signing and native builds. Do not
   invent a bundle/package name or change a registered identifier.
7. Privacy/account-deletion API URLs currently sit behind recovery restriction.
   A store reviewer needs working public policy/deletion information, not 503.
8. Confirm the support inbox can receive and answer mail. An address appearing
   in source code is not evidence that it exists.
9. Screenshots and native acceptance are outstanding. A development screenshot,
   mockup or Expo Go preview is not proof of a working signed store release.

## App Store Connect

Suggested category: Productivity. Final category and age-rating answers must
reflect the shipped app; do not assume an age rating.

- Confirm the existing app record, Bundle ID and SKU with the owner.
- Confirm Paid Apps Agreement, banking and tax status in App Store Connect.
  The owner reported Apple payment setup complete; verify the console state.
- Copy the Apple fields from listing.json. Use plain descriptions without
  unsupported claims such as automatic rent collection or verified KYC.
- Complete App Privacy for the shipped app, SDKs and backend processors.
- Confirm app encryption/export-compliance answers for the actual binary;
  do not blindly assert an exemption.
- Use authentic screenshots from each required supported device class.
- Provide a functioning non-owner landlord reviewer account, instructions for
  access to all reviewed features and a working contact. Supply credentials
  directly in App Store Connect, never in this pack or chat.
- Show recurring-subscription price, billing interval, allowance, renewal,
  cancellation, privacy and terms before purchase; provide restore purchases.
  Complete sandbox purchase/restore checks before describing purchases as ready.
- Connect the owner's Apple developer account through Replit Expo Launch on
  replit.com when the build is ready. Expo Launch handles iOS submission.
- Do not submit while the backend is restricted or native payments are missing.

## Google Play Console

Suggested category: Productivity. Free download does not mean subscriptions
are free. Final declarations must match the actual release.

- Confirm the existing My Kirayedar app record and final package name.
- Finish developer-account, device and merchant verification requirements.
- Complete Main store listing with the Google fields and provided artwork.
- Complete App access, Data safety, Privacy policy, Ads, Content rating,
  Target audience and any financial-feature declarations shown in the console.
  Assess rent/expense tracking against Google's questions; do not blindly
  answer that the app has no financial features.
- Register a functioning public account-deletion page as required.
- Upload a signed Android App Bundle through the owner's supported Android
  build/upload process. Direct Google Play publishing is not supported by
  Replit. This pack does not create or sign an AAB.
- For a fresh personal account: at least 12 testers opted into closed testing
  continuously for 14 days, then apply for production access. Internal testing
  alone does not satisfy this gate. Meeting the numbers is not automatic approval.
- Collect real feedback and document changes for the production-access request.
- Keep cross-border paid sales disabled until BillDesk verification completes.
  Do not invent a public Play listing link for the BillDesk form.

## Privacy and Data safety worksheet — not final checkbox answers

Review every data category against the actual signed app and backend.
Account creation alone does not describe the full tenant-document processing.

| Observed data/feature | Review before declaring |
| --- | --- |
| Account name, email and authentication identifiers | Account management, linkage, deletion and Clerk processing |
| Tenant names/contact details and tenancy/property records | Data about third parties uploaded by a landlord, necessary purposes and lawful authorisation |
| Rent, deposits, expenses and package/payment history | Financial information, billing providers and applicable legal-retention exceptions |
| Agreements and optional PAN/Aadhaar/licence/school ID uploads | Files/documents and their sensitive contents; minimise collection, never declare only anonymous data |
| Document access/deletion/recovery audit records | Identifiers, access restrictions, purposes, retention, backup handling |
| Device notifications and sharing/WhatsApp actions | Actual permissions and what leaves the app when a user shares |
| SDK/backend diagnostics or payment processing | Verify actual shipped SDKs/providers and collection; do not infer zero collection or sharing |

Do not claim no data collected, no third-party processing, end-to-end encryption,
immediate deletion or guaranteed backup expiry without evidence. Store
definitions of collection, sharing and linkage differ; complete each console's
questionnaire, not a blanket equivalent answer. Review children/target audience
separately: retaining a school ID does not make the service a children's app.

## Genuine screenshot brief

Capture only after a signed reviewer build can reach the correct backend.
Use a separate approved demonstration account with synthetic names and records,
not real tenant information, identity documents, payment references or the
owner-only administrator screen.

1. Landlord overview with clearly labelled sample rent and tenant totals.
2. Tenant list and tenant detail showing dates, agreed rent and deposit.
3. Manual rent/payment-history view.
4. Property and expense management.
5. Rent/lease reminder controls.
6. Reports and CSV export, only for the plan where actually available.
7. Package screen only after real native products and prices are loaded.

Use each store's current device-size requirements; capture the real app, remove
development warnings/status overlays and avoid misleading feature claims.
The included feature graphic is promotional artwork, not an app screenshot.

## Price reference — not product creation

- Free: one tenant.
- Basic: INR 10 per tenant/month or INR 120 per tenant/year before any
  transparently disclosed discount.
- Plus: INR 99/month or INR 999/year, up to ten tenants.
- Portfolio: INR 249/month or INR 2,499/year, up to thirty tenants.

Basic requires an explicit store-compatible capacity/product scheme. Do not
invent automatic per-tenant charges or silently bill beyond approved capacity.
Verify available India price points and subscription disclosures in both stores.

## Official references

- Apple app information: https://developer.apple.com/help/app-store-connect/reference/app-information/app-information
- Apple review guidelines: https://developer.apple.com/app-store/review/guidelines/
- Apple App Privacy: https://developer.apple.com/app-store/app-privacy-details/
- Google listing: https://support.google.com/googleplay/android-developer/answer/13393723
- Google graphic assets: https://support.google.com/googleplay/android-developer/answer/9866151
- Google personal-account testing: https://support.google.com/googleplay/android-developer/answer/14151465
- Google Data safety: https://support.google.com/googleplay/android-developer/answer/10787469
- Google account deletion: https://support.google.com/googleplay/android-developer/answer/13327111
- India merchant verification: https://support.google.com/paymentscenter/answer/7421525

## Regenerate the pack

Run `node release/store-submission/build-pack.cjs`. It uses the existing
ImageMagick installation, validates text limits and writes only to
generated-artifacts/store-submission (ignored by Git and deployment).
It does not access credentials, run the app, create purchases or change records.
