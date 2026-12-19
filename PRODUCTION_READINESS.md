# My Kirayedar — release readiness

> **Current publication policy:** See [PUBLICATION_CHECKLIST.md](PUBLICATION_CHECKLIST.md).
> The recovery gate described in historical evidence below has been removed
> from ordinary app access in source. No custom provider report, recovery
> reference or backup-clearance record is a publishing prerequisite.
> Erased-subject/document checks and destructive-operation guards remain.
> The existing live deployment must still be republished and checked; native
> acceptance is not complete. The sections below retain historical findings,
> not an instruction to recreate the former blanket gate.

Current setup sequence: see [PRODUCTION_SETUP.md](PRODUCTION_SETUP.md).
`pnpm run production:readiness` is a read-only configuration inventory, not
release approval or provider/legal verification.

## Historical backup/recovery investigation

The fail-closed production recovery gate is active. The independent write-ahead
ledger, erased-object/account access denial and owner-approved replay/verify/open
CLI are implemented, but ledger isolation, backup expiry and real-provider
recovery remain unverified. Read
[RECOVERY_RUNBOOK.md](RECOVERY_RUNBOOK.md) and the
[evidence register](legal/backup-recovery-evidence.md).
The production runtime received the documented, expected App Storage metadata
403. Bucket policy controls are not exposed to apps; this is not a permission
the owner must repair. A successful public backend deployment is confirmed,
but remains recovery-locked. The protected operator channel works; the recovery control is
unavailable and the intent set is empty, neither of which establishes historical
coverage. A workspace-only effective-permission test also reports ledger-object
delete permission, so a separate bucket is not proof of tamper protection.
Independent restrictions/restore exclusion, historical deletion coverage,
approved ledger expiry and an actual wholly synthetic provider restore
rehearsal remain launch blockers.
Replit explicitly documents the lack of App Storage versioning/lifecycle/retention
controls. Do not block development
waiting for unavailable owner reports or request unsupported bucket grants.
Accept documented managed private-bucket/PAP and GCS baseline encryption
guarantees as provider evidence; actual selected database backup settings and
unexposed provider-copy/expiry and processor-handling questions remain separate. See
[the managed-service assessment](legal/replit-managed-recovery.md).
Production automatic deletion remains disabled; this is not recovery clearance.
**Publishing production code without the approved independent ledger/control
and target-bound clearance will intentionally return 503, not open access.**

## Current status

The financial-configuration framework is implemented **disabled by default**,
as requested. See [configuration and launch blockers](legal/financial-retention-configuration.md).
It blocks erasure of financial accounts, supports restricted pending review,
and records an owner-only, non-cascading audit trail. This is not activation of
selective financial retention, automatic expiry or a compliance archive.

**Retention configuration is still a launch blocker.** The supplied version 0.1
PDF includes an approval record; its revision supplies 11-month financial periods
but omits complete start-trigger/expiry-action rules. The owner clarified the
agreement term as 11 months from its date, extendable; this must not be used as
an automatic financial/document deletion deadline. See
[the source review](legal/retention-schedule-review.md) and
[RETENTION_REQUIREMENTS.md](RETENTION_REQUIREMENTS.md) for missing exact
rules and remaining verification gaps. Active-tenancy review, private export and
documented hold/release controls are implemented in development. Automatic
selective and post-tenancy retention remain disabled; no compliance archive,
expiry worker or production-data operation is authorised by an approval claim.

Tenant document consent, withdrawal, manual expiry review and scoped file/tenant
erasure safeguards are implemented in development. See
[document privacy operations](legal/tenant-document-privacy.md) for owner steps,
synthetic test commands and explicit limits. This is not automatic scheduled
deletion, real backup-provider verification or native-device certification.

Scoped recovery now checks immutable document IDs, storage paths and tenant
bindings before deletion, and verifies remaining metadata/references independently.
Deletion rosters, tenant/profile counts, JSON handovers and ordinary document
reads exclude independently protected restored tenants. Synthetic regressions
exercise extra/rebound documents, cross-account links, holds, expiry protection,
orphan references, audit events and actual streamed account archives.

Historical v1 journals cannot supply missing document/tenant authorization from
a restored database: restored scoped records with insufficient proof stop for
manual review instead of being silently erased or certified. Do not approve
recovery clearance without resolving those cases and completing the independent
real-provider backup/expiry evidence and restore rehearsal gates.
The latest supplied policy is recorded in disabled financial configuration;
no automatic financial process or production record change is enabled.

**Not approved for customer launch yet.** The public backend exists and remains
recovery-locked. Development accounts are not production users. The latest
recovery recheck was read-only and performed no production-data or infrastructure
change; startup success is not approval to open account access.

## Hardening completed

- Private/no-store API responses, controlled cross-origin access, account-aware request limits, bounded uncompressed request parsing, sanitized JSON errors and reduced duplicate authentication/database work.
- Static-file paths reject traversal and symlink escapes; invalid request URLs and missing-file errors do not crash the server. Mobile packaging uses its own temporary Metro port instead of colliding with Canvas.
- Compatible dependency security patches, Expo-aligned document picker and required Metro peer. Unused location/image-picker packages removed; native location/audio permissions blocked.
- Cross-platform tenant-removal confirmation with visible failures instead of a native-only alert.
- Native release configuration refuses preview backends, development Clerk keys or missing store identifiers.
- Hosted billing integrations are removed; stored external bindings and unfinished checkouts still block erasure for manual review. Removing software does not establish provider termination.

## Required before launch

1. **Review the existing production backend:** deployment and production database now exist. Review copied records, schema migrations and actual backups before authorised changes; do not copy more demo accounts into production or erase existing records without review. Configure `APP_OWNER_EMAIL` privately for the real owner. Do not change it in client code.
2. **Set the real service URLs:** obtain the current published URL from the deployment service, then configure `EXPO_PUBLIC_API_URL` for native builds. Never use a `.replit.dev` address in production. `CORS_ALLOWED_ORIGINS` is a comma-separated list of additional approved browser origins; native requests do not need a browser origin.
3. **Authentication:** Clerk is Replit-managed; development test keys are expected and production uses its separate managed instance. Do not manually copy development keys or users into production. Never bundle secret keys. Confirm production owner onboarding and signup/email verification/password recovery before release.
4. **Payments and payouts:** use direct Apple/Google native billing with `expo-iap`, not RevenueCat. The owner confirmed no real Whop payments and requested complete removal of both providers. Their active code/SDKs and hosted checkout are removed, stored history remains, and purchases stay disabled. Store profile setup is not integrated app billing or proof of real sandbox purchase/restore/renewal behavior.
5. **Store billing:** configure the actual store products, INR pricing, entitlement mappings, secure provider events and purchase restoration before enabling paid packages. Do not silently substitute browser checkout for native subscriptions.
6. **Privacy and deletion:** owner-approved information and `support@mykiraydar.com` are now available in native Privacy, with signed-in deletion requests and owner review. Public deletion information is served at `/api/account-deletion` (also `/api/privacy/information`); register its actual published URL with the stores after deployment. Erasure is guarded by legal review, sole-owner protection, account freeze/link expiry, fresh provider termination and retryable private-file/identity cleanup. **Release is still blocked** on owner/legal confirmation of category-specific financial retention/fields, processor/security review, and verified backup expiry/restore deletion replay. Service targets (3 business days acknowledgement, 15 calendar days completion, backups targeted within 90 days) are not statutory guarantees or verified infrastructure settings. See `PRIVACY_OPERATIONS.md`; legal holds are temporary review, not approval for indefinite whole-account retention.
7. **Native signing and listings:** confirm final store identifiers without changing existing registered IDs. Replit Expo Launch handles iOS submission; direct Google Play publishing is not supported. Static `app.json` is in place; preserve release validation and never embed server secrets. Complete the stores' required testing and review, including actual signed-device cold launch.
8. **Remaining dependency findings:** the API/shared/Drizzle validation now uses patched Zod 4.6.7 with regenerated schemas and migration tests. Expo's Zod 3 remains a tooling-only high finding; its latest inspected upstream CLI still uses Zod 3. The decoder and deepmerge have tracked compatibility-preserving security backports. The audit still reports **1 high and 2 moderate** by upstream version; do not suppress them or claim a clean scan. Public release remains gated on upstream fixes or explicit residual-risk review. See `DEPENDENCY_SECURITY.md` for exposure, owner-visible validation differences, patch maintenance and verification evidence.
9. **Final acceptance:** install signed Android/iOS builds and verify native file picking/upload, notification permission/reminders, sharing, app-return links and sign-in on real devices. Web-preview checks cannot certify these.

## Repeatable checks

```sh
pnpm run security:check
pnpm run security:check:self-test
pnpm run typecheck
pnpm run build:product
CI=1 pnpm --filter @workspace/my-kirayedaar exec expo install --check
node --test artifacts/my-kirayedaar/scripts/release-safety.test.cjs artifacts/my-kirayedaar/scripts/dependency-security.test.cjs
```

Backend unit tests use the existing esbuild/Node test convention. Use only isolated synthetic records, never real tenants/KYC files. Do not publish or run production migrations without the owner's approval.
