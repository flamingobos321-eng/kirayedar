# My Kirayedar — production setup

This is a preparation checklist, not permission to release or erase records.
A public backend deployment now exists at `https://my-kiraydar.replit.app`
(verified from Publishing on 2026-10-28). Its `/api/healthz` returned HTTP 503
during this preparation review: deployment success is not customer readiness.
This task performed no deployment, live charges, production migrations,
erasures or store submissions.

## Read-only configuration inventory

Run `pnpm run production:readiness` in the environment being assessed. It prints
configuration names/statuses only and never connects to a database or service.
A local run does not establish the production environment's status. A zero exit
code means only that the listed configuration checks passed, not launch approval.
Do not put credentials in commands, chat, checked-in files or report attachments.

## Production backend sequence

1. Review the Publishing configuration and database schema changes before
   publishing. Keep development/demo identities and tenant data out of production.
2. Use Replit-managed Clerk. Development test keys are normal; production uses
   its separate managed instance. Do not copy test keys to production or ask the
   owner to replace managed credentials manually. Establish the real app owner
   through the authorised production onboarding process.
3. Obtain the real production URL from Publishing after deployment; do not
   construct one or reuse a development URL. Native builds need that real
   API origin. Set `CORS_ALLOWED_ORIGINS` only for additional approved browser
   origins; it is not a wildcard.
4. Configure private production App Storage. Configure `DELETION_LEDGER_DIR`
   in a separate private bucket outside the document/database restore set.
   Do not use the tenant-document bucket for the independent ledger.
5. Obtain actual backup/expiry and historical erasure evidence. Use the existing
   authorised recovery procedure to produce a report bound to this database.
   Never create a dummy `open` control record or bypass the API recovery gate.
   Without valid clearance ordinary API routes intentionally return 503,
   including `/api/healthz`. Deployment startup uses `/api/startupz`, a constant
   process-alive response that does not establish customer readiness.
6. Review and complete category-specific financial approval. Leave automatic
   financial deletion and selective archiving disabled until approved and
   verified. Agreement and tenancy rules remain unchanged.
7. Use direct Apple/Google purchases with `expo-iap`, not RevenueCat or Whop.
   The owner requested both providers' complete removal and confirmed no real
   Whop payments. Do not restore their code. Stored external references still
   require manual billing review. Store setup alone does not verify native
   purchases, restoration or entitlement/capacity enforcement.
8. Use the supported Expo Launch release process after the gates below pass.
   Static `artifacts/my-kirayedaar/app.json` now contains the owner's confirmed
   iOS bundle identifier `com.vian.mykirayedar`. Do not change it or generate a
   replacement. The owner also confirmed Android package `com.vian.mykirayedar`;
   its missing static configuration is pending the native-purchase handoff.
   Replit's direct mobile submission supports iOS, not Google Play.

## Mobile preparation — not submission approval

Dynamic Expo configuration has been removed. Version `1.0.0`, iOS build number
`1`, Android version code `1`, existing plugins/assets, and blocked location/audio
permissions are stored in static `app.json`. Before reusing these initial build
numbers, check whether that version/build was already uploaded in the store.
The owner now reports TestFlight `1.0.0 (2)` installed. Source build number `1`
is not proof of the installed binary's source or the next available Apple build
number. Never reuse an uploaded build; confirm the latest actual store number
and Expo Launch's increment before signing.
The confirmed bundle ID is not evidence that signing, store agreements or app
review are complete.

Configure the mobile production build environment through Replit's supported
settings, never by embedding credentials in `app.json`:

- `EXPO_PUBLIC_API_URL`: the verified published HTTPS **origin**, without `/api`.
  Obtain it from Publishing, not a preview URL. Generated requests add `/api`.
- `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY`: the managed **production** publishable key.
  Static config no longer copies `CLERK_PUBLISHABLE_KEY` into Expo `extra`;
  the exact public variable must be available when bundling. Do not copy test
  keys or expose Clerk secret keys. Development startup already maps the
  development publishable key for its own preview.
  Publish injects managed Clerk settings automatically; the build entry points
  forward only the managed public value before strict validation. Absence from
  a stored-environment inventory is not proof that the signed build lacked it.
  Do not ask the owner to manually replace managed Clerk keys.
- Do not use `IOS_BUNDLE_IDENTIFIER` or `ANDROID_PACKAGE` as overrides; confirmed
  identifiers belong in static `app.json`. Conflicting iOS overrides fail checks.

Run `pnpm --filter @workspace/my-kirayedaar run release:test` for synthetic
regression checks and `pnpm --filter @workspace/my-kirayedaar run release:check`
in the intended production build environment. The latter always enforces iOS
configuration checks, even without `APP_ENV`. Static deployment builds also
enforce them before touching build outputs. Metro checks production contexts
(`NODE_ENV`, `APP_ENV` or production build profile); the native post-install
hook runs the explicit check plus existing security checks. These are local
configuration safeguards, **not** proof of backend reachability, privacy,
recovery clearance, store registration or Apple acceptance.

Before the owner starts Expo Launch:

1. Resolve every backend/privacy/recovery blocker below, verify public API
   reachability and production sign-in without a Replit collaborator session,
   and obtain authorised production release review.
2. Complete native purchase/restore acceptance, privacy/deletion reviewer pages,
   App Store privacy disclosures, support/contact details, screenshots and
   review access using the actual app behaviour and approved privacy policy.
3. Confirm `com.vian.mykirayedar` matches the owner's Apple Developer and App
   Store Connect records. Confirm signing/account agreements in Expo Launch.
4. Use Replit's guided Expo Launch for iOS build and submission only, with a
   separate explicit owner decision to submit. Do not use EAS CLI or manual iOS
   upload as an alternative.

Google Play Console registration, merchant/payout setup, applying the confirmed
Android package and required testing remain a **separate** process. The matching
package was explicitly confirmed by the owner, not inferred from iOS.
Replit does not directly publish
to Google Play; an iOS configuration check does not require an Android package.
`node artifacts/my-kirayedaar/scripts/release-config.js --android` is only a
future Android configuration check, not a publishing command.

## Current blockers, separate from configuration presence

- Published origin identified, but API health returned 503; production auth,
  recovery clearance and mobile build configuration still need verification.
- Independent ledger location is configured and workspace read access has been
  checked; production permissions and database-bound recovery clearance are not
  established. Provider backup/recovery evidence is still outstanding.
- Financial retention approval remains incomplete for the disabled categories.
- Native IAP integration, store products and purchase/restore acceptance remain
  incomplete. Do not advertise packages as purchasable.
- Signed mobile acceptance and store-required testing/review remain outstanding.
  A request to skip optional browser testing cannot waive Google's requirements
  for a fresh personal developer account.
- BillDesk cross-border verification is pending; it is not proof that domestic
  payouts or the rest of merchant onboarding are complete.

## Publishing limitation

Do not publish a customer-accessible service and call it ready while the above
controls are unresolved. A deployment that remains recovery-restricted is not a
usable customer launch. Production release and data/schema changes require
owner review in the publishing flow.

## First restricted deployment

`RECOVERY_LOCKED=true` is configured in the production environment for initial
setup. Keep it set while reviewing/creating the production database through
Publishing, with development-data copying disabled. Do not run custom migration
scripts or seed customer/demo records in production. Use Private publishing
visibility if available; app-level maintenance remains enforced regardless.

The constant startup probe permits the process to start without falsifying
recovery approval. The app is not usable by customers in this state. After the
owner initiates publishing, obtain the real production URL, confirm production
storage/authentication and complete the authorised recovery process for that
database. Only then may the explicit lock be removed and ordinary access
considered. Replit's Publishing flow, not an agent script, provisions/migrates
the managed production database.
