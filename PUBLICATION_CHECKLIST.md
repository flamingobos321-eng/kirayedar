# My Kirayedar publication checklist

Current scope: a simple landlord notebook for tenants, agreement dates, rent,
payment notes, deposits, expenses and private tenancy documents.

## Removed or simplified blockers

| Former requirement | Classification and change |
| --- | --- |
| Custom “open recovery” control plus signed clearance report before every request | Unnecessary launch dependency. Removed from ordinary API and Clerk proxy access. |
| Public recovery-operator HTTP workflow | Unnecessary notebook surface. Unmounted. Offline incident utilities are not a customer publication requirement. |
| Provider-report uploads, owner recovery-reference forms, manually managing internal Replit backups | Not Replit publishing requirements. No such proof is required for ordinary launch and none was fabricated. |
| Knowing unexposed hidden-copy expiry before allowing sign-in | Not an ordinary availability prerequisite. Provider limits remain documented, not guessed. |
| Blanket financial retention for landlord rent/deposit/expense notes | Removed with owner approval. Actual platform billing evidence and specific holds stay separate. |
| Automatically treating every deletion review as a legal hold | Simplified: ordinary eligible deletion is the default; financial details are behind exceptions. |
| Unfinished automated deletion as a global app lock | Removed as an availability prerequisite; automation remains disabled. |
| Missing Android package and stale iOS source build number | Source now uses approved `com.vian.mykirayedar` for both platforms and iOS build 3. Confirm Apple has not already used 3 before upload. |

No new backup system was built. Existing minimal erasure markers remain because
they stop erased records/documents becoming accessible after a restore. They
are not copies of customer documents. Auth, owner checks, tenant isolation,
private document checks and destructive-operation locks remain in place.

## Essential launch requirements still outstanding

1. **Apply and check the backend deployment.** The currently serving autoscale
   deployment was successfully built but still serves the former recovery 503.
   Source changes do not update the published service automatically.
2. **Production sign-in and reviewer access.** Verify real production Clerk
   initialization, signup/sign-in, and a separate landlord reviewer account.
   Do not reuse development reviewer credentials as proof.
3. **Real signed-in iPhone and Android acceptance.** Tenant CRUD, agreement
   dates, rent/history, deposits, expenses, document upload/read/privacy and
   account-deletion request/access must be tested on signed native apps.
   No such pass is claimed.
4. **Reasonable account deletion.** In-app requests remain available, but
   automated irreversible cleanup is disabled. Verify the actual supported
   deletion-to-completion process before public store review. Do not promise
   completed erasure when only a request exists. Use synthetic destructive tests.
5. **Purchases, if launching paid features.** Current checkout does not contain
   `expo-iap`. Native integration and real sandbox purchase/restore/renewal/
   cancellation/capacity acceptance are required before enabling paid buttons.
   This is not a reason to enable live billing or invent successful transactions.
   If launching without purchases, all unavailable paid actions must stay disabled.
6. **Store requirements and disclosures.** App Store listing, review access,
   privacy/deletion URLs and privacy declarations must match actual collection
   and behaviour. Apple membership/signing/provisioning must succeed in the
   real publishing flow. Do not submit a public release before native acceptance.

No security-scan, typecheck or startup response substitutes for these checks.
Selected provider backup windows and actual provider restore testing remain
operational evidence gaps, not demands for inaccessible reports.

The actual artifact configuration was inspected: the API production build is
`pnpm --filter @workspace/api-server run build`, its run command starts the built
server with `NODE_ENV=production` and port 8080, and its platform startup probe
is `/api/startupz`. The mobile deployment builds and serves the static Expo
output. These configured requirements contain no custom recovery-report step.
The API build/start and local route checks succeeded; a new signed native upload
and a freshly republished production auth flow have not been verified.

## Exact publishing sequence

1. Republish the **existing API/autoscale deployment**, not a new product or
   database. Keep automatic deletion and live billing disabled. Do not reset,
   migrate destructively, replace, or restore customer data.
2. Check the verified deployment URL, `https://my-kiraydar.replit.app`:
   `/api/startupz` and `/api/healthz` should return 200. An unauthenticated
   `/api/admin/deletions` must remain 401. The retired
   `/api/operator/recovery/status` should be 404. Then test the actual Clerk
   initialization/sign-in; health alone does not prove auth works.
3. Reopen the existing TestFlight app and retry sign-in against the updated
   backend. If the current binary has a separate configuration/native issue,
   build a new test binary rather than weakening authentication.
4. For a new iPhone build, use this mobile app's Replit Publish/Launch flow,
   confirm the existing Apple app `6828054132` and bundle
   `com.vian.mykirayedar`, and choose an unused build number (source currently 3).
   Replit handles the native signing/upload flow. Check real upload/signing
   results; the current log lookup returned no launch session, so there is no
   newly verified signed binary from this work.
5. Install via TestFlight and perform the signed-in acceptance above with a
   separate synthetic landlord account. Real sandbox transactions must use an
   actual purchase-enabled build, never a mocked SDK or catalog-only check.
6. Android publishing is not currently provided by Replit Expo Launch. Use an
   Android-capable signed-build pipeline for an AAB with package
   `com.vian.mykirayedar`, then create or open My Kirayedar in Play Console and
   upload it to the internal-testing track. Supply reviewer access and complete Play declarations.
   Do not claim an APK/AAB exists until a successful signed build is available.
7. After native acceptance and the store requirements are complete, submit for
   public review. Publishing has **not** been certified unblocked by this work.

## Provider sources checked

- https://docs.replit.com/features/data-and-storage/object-storage
- https://docs.replit.com/features/data-and-storage/data-recovery
- https://docs.replit.com/build/mobile-upload-ios
- https://docs.replit.com/build/mobile-testflight
- https://docs.replit.com/build/mobile-publish-ios

Replit documents managed database recovery. App Storage does not expose bucket
lifecycle/versioning/retention-policy controls to apps. Do not request unsupported
permissions or treat an expected bucket-metadata 403 as a broken setup.
