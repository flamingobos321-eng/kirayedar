# First signed iPhone sandbox purchase build

Status: blocked on the native-purchase implementation handoff and isolated
backend configuration. No IPA, TestFlight upload, native purchase verification,
or public release has been produced by this inspection.

## Signed-build preflight — 29 October 2026

- The owner confirms an existing TestFlight **1.0.0 (2)** on iOS 27.2:
  logo for roughly two seconds, then a persistent white screen beyond twenty
  seconds, not a return to the Home Screen. No recording is required to establish
  that reported symptom. This inspection has not reproduced it on the device.
- The supported `getExpoLaunchLogs()` service returned no session for **this
  workspace**. The owner subsequently confirmed build 2 was created through
  this project's Publish pane. Accept that report; the missing service record
  is not evidence of a different project. Signing/provisioning and the exact
  source/configuration embedded in build 2 remain unavailable from that service.
- Stored production configuration contains the verified API origin
  `https://my-kiraydar.replit.app`, but no
  `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` or `EXPO_PUBLIC_CLERK_PROXY_URL` was found.
  The former is consumed by native startup/release checks, but Replit-managed
  keys are injected at Publish time: their absence from stored settings alone
  is **not a proven configuration gap or proof of build 2's contents**. Do not
  manually replace managed keys. The build now forwards the managed publishable
  value into the explicit public variable before production validation and
  Metro compilation, while retaining test-key rejection and excluding server
  secrets. Confirm actual Launch bundling and matching public configuration.
- The current checkout still has no `expo-iap` dependency/plugin or
  `STORE_BILLING_SETUP.md`. It cannot be submitted as the latest purchase build.
  Consume the native-purchase task's reviewed, merged handoff; do not duplicate
  its transaction/restore implementation or restore retired billing integrations.
- Source identity remains `com.vian.mykirayedar`, version `1.0.0`, build `1`.
  Confirm the latest actual Apple build and increment through Expo Launch;
  do not guess uniqueness or reuse the owner's installed build number.
- Production recovery clearance remains outstanding. A successful startup probe
  or completed provider-capability assessment does not waive customer-health,
  authentication/review-access or sandbox-isolation prerequisites.

No new signing material was created/revoked, native upload was started, public
review was submitted, or real charge was made by this preflight. Signing,
production-origin bytes in the actual binary, cold launch, deep links and
review-account access remain **UNVERIFIED**.

After the managed-key forwarding correction, all nine release/environment
regressions passed, including rejection of test/missing keys, acceptance of
the injected managed public key and filtering of server credentials.
Expo dependency alignment and Expo Doctor passed (21/21 checks). The restarted
development preview rendered the sign-in form. These are not evidence that
TestFlight build 2 is fixed or that a replacement signed binary was tested.
Production recovery protection and sandbox-isolation requirements are unchanged.

## Owner-approved scope

- Direct Apple/Google purchases with `expo-iap`, not RevenueCat.
- Existing Apple app: `6828054132`. Keep the iOS bundle identifier and Android
  package exactly `com.vian.mykirayedar`.
- Use the approved 22-product catalog, prices and capacities from
  `STORE_BILLING_SETUP.md` in the purchase implementation workspace.
- Google Play records/products do not exist yet. Android purchasing stays
  unavailable; it must not hold up an iPhone-only sandbox build.
- Keep live billing disabled. Do not submit a public release or make real
  charges. The owner confirmed no real legacy-provider payments and requested
  complete removal of Whop and RevenueCat. Do not restore their wiring.
- Tenant creation must never increase a charge or select a larger subscription
  automatically. Capacity upgrades require an explicit store purchase.

## Inspection findings — 29 October 2026

- The main checkout does not contain `STORE_BILLING_SETUP.md`, an `expo-iap`
  dependency, or its Expo config plugin. It cannot yet be built as the latest
  purchase implementation described by the owner.
- Main static config has the correct iOS identifier. Its Android package is
  absent; the purchase handoff must add the exact registered package, not
  invent a different one.
- Both Apple credential sets are present in Secrets. A read-only signing
  inventory attempt could not parse the App Store Connect catalog private key
  available in this workspace, including standard PEM/escaped/base64 formats.
  No key was printed, changed, rotated or revoked. This is not a rejection of
  the separate Apple purchase-verification key accepted in the purchase task.
  Reconcile the secure credential handoff before relying on this API check.
- Distribution certificate/private-key availability, provisioning, latest
  uploaded build number, agreements and TestFlight eligibility are unverified.
- The saved purchase task still mentions RevenueCat. The queued iPhone task
  still describes production testing and does not depend on the purchase task.
  Neither task's saved scope or dependencies were modified by this inspection.

## Required handoff and ordering

The purchase implementation must reach an approved, merge-ready code checkpoint
before signing. Do not build an old main checkout or invent a second purchase
implementation here.

Avoid a dependency cycle: real purchase verification requires the signed build.
Do not make the signed-build task wait for completed real-device purchase tests
in the implementation task. If the implementation task is formally scoped to
code readiness, its completion must explicitly leave native verification
pending; the signed-build/testing task owns the real sandbox evidence.
Changes to queued project-task instructions/dependencies require Plan mode.
An already-running isolated task needs the owner's reply in that task for a
new instruction; this document does not send that reply.

Purchase implementation handoff must include:

1. `STORE_BILLING_SETUP.md` and all approved product mappings, with real store
   display prices and approved capacity limits.
2. A compatible pinned `expo-iap` dependency, config plugin, lockfile and
   native-build evidence; importable JavaScript alone is insufficient.
3. Server-side Apple sandbox transaction/renewal verification, ownership
   binding, idempotency and an authenticated restore/reconciliation path.
4. Independent sandbox configuration and explicit live-billing-off defaults.
5. Confirm retired hosted billing stays removed and tenant creation never increases charges.
6. An explicit list of unverified real-device flows, not a purchase-ready claim.

## Sandbox isolation gates

Before any upload, provide a stable HTTPS sandbox backend with a separate
database, storage, authentication environment and dedicated landlord account.
Do not use production customer records, customer credentials, recovery control,
deletion ledger or production billing event destinations. Do not restore production data
to this environment.

Verify the mobile build points exclusively to that backend and its matching
public authentication configuration. Existing production build protections
remain unchanged. Sandbox configuration must be explicit and must not turn
production keys or development preview hosts into implicit exceptions.

The sandbox server must verify Apple's signed sandbox transactions and
notifications and reject production-environment purchase evidence. Binding
checks must prevent a different landlord from claiming the same transaction.
The Sandbox Apple Account is separate from the application's landlord account.
Set Apple's **sandbox** server-notification destination to this backend; leave
the production destination and all production recovery restrictions untouched.

## Signing and TestFlight gates

Use Replit's supported Expo Launch flow, not an EAS CLI workaround. Select the
existing Apple app and the correct Apple Developer team. Launch must confirm or
create valid distribution signing material and an App Store provisioning
profile for `com.vian.mykirayedar`. Do not revoke existing certificates.
Catalog and purchase-verification API keys are not themselves proof of access
to a distribution signing private key or provisioning profile.

Check active membership, the Paid Applications Agreement, a unique version/build
number, the native purchase module in the compiled binary, accurate export
compliance answers, and internal TestFlight tester access. Supply beta test
information where required. Upload for **internal TestFlight testing only**.
Do not select public App Store review/release or external beta review.

Apple's sandbox minimum product metadata includes reference name, product ID,
localized name and price. Check subscription duration/localization and sandbox
storefront availability against the approved catalog. Investigate all reported
`MISSING_METADATA` states; do not assert that they all block internal testing,
or waive a missing field that prevents StoreKit product lookup. Public review
metadata and sandbox eligibility are different gates. Apple notes metadata
changes can take up to an hour to reach sandbox.

## Real sandbox acceptance evidence

All rows remain **NOT RUN** until the signed build is installed on an iPhone
and real Apple sandbox transactions are observed. Mocks, API-key authentication,
catalog reads, JavaScript export and successful compilation do not pass them.

| Flow | Required evidence |
| --- | --- |
| Purchase | StoreKit product ID and localized price; signed Sandbox transaction verified by the isolated server; correct landlord entitlement and exact capacity. Cover the 22-product mapping without making real charges. |
| Cold restart | Force-quit/relaunch the same build; server-reconciled access and capacity persist without granting access solely from local cache. |
| Restore | Restore using the same sandbox store identity and bound landlord, including reinstall where practical; no duplicate grant and no cross-landlord transaction claim. |
| Capacity | For each approved capacity, boundary addition succeeds and the next is blocked unless the user explicitly buys a larger pack. No automatic charge, product switch or renewal-price increase. |
| Renewal | Real accelerated sandbox renewal reconciles the new signed expiry, including duplicate/out-of-order notifications; do not hardcode ordinary production billing periods for sandbox. |
| Cancellation/expiry | Turning renewal off keeps access only through the verified funded period; expiry/revocation removes the entitlement correctly. Cancellation is not immediate expiry. |
| Retired billing | No retired-provider SDK, checkout or portal is restored. Stored financial/privacy safeguards remain; any historical external binding requires manual review. |

Record the exact uploaded version/build, installation method, sandbox backend
identity, redacted transaction/event references and observed outcomes. Do not
record passwords, tokens, signing keys or raw receipts in this document.

## Exact owner action before signing

### Startup investigation — 29 October 2026

The owner reports a white screen on iOS 27.2 with TestFlight **1.0.0 (2)**.
The cause in that installed binary is not yet established. The current source
now places font initialization inside the root error boundary, keeps a visible
asset-loading state, bounds the font/splash wait at ten seconds, handles splash
promise failures, and shows a missing-public-configuration message rather than
throwing before the boundary. Authentication/recovery gates remain unchanged.

Typechecking, release-safety checks and an iOS Hermes export passed. The export
used synthetic public configuration only and is **not** a signed test build.
Clean web signup startup was verified. Browser attempts to hold font loading
could not exercise the actual loader, so the timed font-failure state remains
unverified; do not report that fault-injection check as passing.
Do not distribute that temporary export. No new TestFlight binary was uploaded
by this investigation. A newly signed build containing these changes still
requires physical-device cold-launch verification; browser behavior cannot
prove native splash or module initialization.

Reply in the active native-purchase task:

> Prepare the merge-ready expo-iap implementation and STORE_BILLING_SETUP.md
> for the first signed iPhone sandbox build. Preserve com.vian.mykirayedar,
> the 22 approved Apple products, the removal of retired billing providers, and
> live-billing-off defaults. Provide the isolated sandbox backend/auth setup
> and list real-device tests as pending. Do not mark purchases verified.
> Hand off the code for merge so the signed-iPhone task can build and test it.

Approve the completed implementation handoff for merge only after its declared
scope and checks are reviewed. Then the queued signing task can consume that
merged implementation under the sandbox-only scope above. Do not launch the
current main checkout as the latest purchase build.

## Official references checked

- https://docs.replit.com/build/mobile-upload-ios
- https://docs.replit.com/build/mobile-testflight
- https://developer.apple.com/documentation/storekit/testing-in-app-purchases-with-sandbox
- https://developer.apple.com/help/app-store-connect/test-a-beta-version/testing-subscriptions-and-in-app-purchases-in-testflight/
