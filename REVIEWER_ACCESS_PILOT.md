# Reviewer access: development pilot, not production approval

## Decision

Do not replace Clerk merely to avoid paid access to its managed dashboard.
The existing Backend SDK supports password verification and single-use sign-in
tickets without changing dashboard settings. These are documented authentication
primitives, not a documented per-user “disable Device Trust” setting.

The development pilot accepts a password only for one configured, synthetic
landlord identity. Clerk verifies that password before the server issues a
60-second ticket; the Expo SDK consumes the ticket and creates a normal Clerk
session. No master password, fixed OTP, account-email override, or global
authentication setting has been added.

This does not promise free hosting or unlimited provider usage. It avoids an
additional paid **dashboard-access** requirement using the already connected SDK.

## Production is unchanged

- Branch: `dev/reviewer-access-pilot`; not merged into `main`.
- No production customer, provider user, database record or environment setting
  was changed. No publication or production authentication migration occurred.
- API routes are mounted only in development outside a deployment. They
  independently require development mode, a Clerk **test** key and an explicit
  pilot configuration. A production release cannot activate them through a flag.
- The pilot option is development-only in the sign-in UI. Ordinary password,
  Device Trust and MFA flows are unchanged.
- Only a configured identity with server-private synthetic/reviewer markers,
  verified primary email, a password, an active landlord account and no deletion
  request qualifies. Banned, locked, owner and erased identities are rejected.
- Existing erasure checks, data ownership filters and subscription controls
  remain in place. Automatic deletion and live billing were not enabled.
- A deployment is identified using the documented `REPLIT_DEPLOYMENT` signal,
  not `REPLIT_ENVIRONMENT`, which reads `production` even in this workspace.

## Security and session behavior

- Password hashes stay with Clerk; the application stores no new password hash
  or copy of a reviewer's password. The password is verified by the Backend API.
- Five attempts per source IP and twenty across the target account are allowed
  per 15 minutes. These development counters are in-process. A production rollout
  needs shared throttling across backend replicas before approval.
- Identity eligibility is checked again after password verification.
- Tickets are single-use, short-lived, sent with `Cache-Control: no-store` and
  never logged or placed in React Query's mutation cache.
- Clerk remains the session authority. Normal server-side Clerk middleware and
  the existing native Clerk SecureStore token cache are reused.
- Clerk's existing password-reset and account-recovery mechanisms remain the
  authority; this pilot does not introduce a second reset mechanism. It is not
  an implementation or verification of any missing password-reset UI.
- A real production reviewer must first complete supported verification for an
  owner-controlled reviewer email. Its regular owner may handle password resets,
  but reviewers must not depend on that inbox for routine sign-ins.
- Disposable development fixtures use Clerk's supported backend provisioning
  and development-only test addresses. This is not evidence of real mailbox
  ownership and must never be used to “verify” a production email address.

## Checks performed

1. API and Expo TypeScript checks passed.
2. Six automated HTTP/security tests passed: production-off guards, disabled
   routes, wrong passwords and user-selection attempts, ineligible identities,
   provider errors and rate limiting.
3. A live **development** provider/HTTP probe created a new synthetic landlord
   and notebook entry. It used the actual pilot handler, identity checks, Clerk
   password verification, ticket issuance and session lookup:
   - ordinary fresh-client password login: `needs_second_factor`;
   - incorrect password at pilot endpoint: HTTP 401;
   - two separately issued tickets: HTTP 200 and `complete` on two fresh clients;
   - both server sessions belonged to the synthetic reviewer and were active;
   - consumed tickets could not be reused;
   - the created user, sessions and notebook records were cleaned up.

These are protocol/server tests, **not** Android installation, Expo UI,
cold-start or TestFlight acceptance tests. No permanent production reviewer was
created and the Google Play reviewer-access requirement remains **unresolved**
until the native acceptance test succeeds.

### Android continuation: actual results and remaining blockers

The continuation was performed on `dev/reviewer-access-pilot`. No APK was built
or installed, no production settings were changed, and no normal customer
authentication code was changed during this continuation.

| Requested verification | Result | Evidence / limitation |
| --- | --- | --- |
| Android development APK containing the pilot | **Blocked, not built** | This workspace has no Java, Android SDK, Gradle, `sdkmanager`, `adb` or emulator executable on PATH, no `/dev/kvm`, and no native Android project generated for this app. No Android build compiler was invoked. |
| First fresh Android installation and correct-password login without OTP | **Not performed** | No controllable Android device/emulator is attached through the available tools. |
| Second fresh Android installation | **Not performed** | Two fresh HTTP clients are not two app installations. |
| Cold app restart and SecureStore session restoration | **Not performed** | SecureStore/Clerk token-cache wiring exists in source; persistence has not been observed on Android. |
| Invalid password | **Passed at development HTTP/provider layer only** | Real pilot endpoint returned 401. |
| Expired unused ticket | **Passed at development provider layer only** | A real route-issued 60-second ticket was left unused for 70 seconds; Clerk returned 400 and did not complete sign-in. No fake clock or malformed ticket was used. |
| Reused ticket | **Passed at development provider layer only** | Both consumed tickets received authentication rejections (400/401/422 required by the probe), not a successful session or an arbitrary provider outage. |
| Non-reviewer account with correct password | **Passed at development HTTP/provider layer only** | Removed the reviewer marker from only the newly created disposable fixture. Its still-correct password could not obtain a ticket (503, fail closed). Restored the marker before the expiry check. Unit tests separately cover other usernames, owner/tenant roles and missing synthetic markers. |
| Session identity | **Passed at development provider layer only** | Two fresh ticket sign-ins completed; server-side Clerk lookups found active sessions for exactly the synthetic reviewer. |
| Signed-in app features and landlord data isolation on Android | **Not performed** | No native UI session was exercised. Creating a fixture tenant does not verify tenant/rent/document/subscription/deletion UI behavior. |

The expanded live probe completed with `productionChanged: false`,
`androidInstallationTested: false`, `cleanupConfirmed: true`,
`expiredUnusedTicketRejected: true` and
`nonReviewerWithCorrectPasswordRejected: true`. All six pilot HTTP/security
tests and the API TypeScript check passed. Passwords and tickets were never
printed. Only newly created disposable development records were modified and
then deleted; no permanent reviewer was provisioned.

**Platform distinction:** Replit's official native-mobile documentation describes
an Android Emulator in the Preview panel. The absence of local SDK tools does
not mean that Replit has no Android preview. However, this agent's available
tools do not expose control of that streamed emulator or installation of a
custom APK. The browser testing tool is Playwright, not an Android runner.
Expo Go/Preview is not evidence that this app's own APK was installed, cleared,
force-stopped or tested for native credential persistence. Replit documentation
also states that direct Google Play publishing is not supported.

References:
- https://docs.replit.com/features/artifact-types/building-mobile-apps
- https://docs.replit.com/build/mobile-preview-testing

### Exact next action to unblock Android acceptance

Provide an Android development machine or test runner with Android SDK/Java and
an emulator or physical Android device that can install this app's own debug
APK. This is an infrastructure prerequisite, not permission to change production
authentication or a request for customer credentials.

On that machine, check out this branch and install the workspace dependencies
using the existing lockfile. Configure **only public development build values**
for `EXPO_PUBLIC_API_URL` and `EXPO_PUBLIC_DOMAIN` (the reachable development
backend origin and hostname), and `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` (the
matching development publishable key). Do not copy the workspace's server
secrets to a build machine or put them into a mobile bundle.

From `artifacts/my-kirayedaar`, Expo's local Android debug command is:

```sh
NODE_ENV=development pnpm exec expo run:android --variant debug
```

This command is a handoff instruction, **not a successful build result**. It
requires the missing native toolchain and may surface additional native build
issues. Preserve `com.vian.mykirayedar`. Do not use the production build profile:
the pilot UI requires `__DEV__`, and the existing release post-install check
intentionally requires live keys and a published backend. Do not weaken that
production check to make development credentials pass.

Once that environment is available:

1. Create the persistent development fixture using the secure seed process
   below, set its non-secret configuration for development only and restart the
   API. Supply the newly chosen password via Secrets, not source, logs or chat.
2. Install the debug APK; clear **only this development app's** storage before
   each fresh-install run. Never clear a customer's installed app/data.
3. Complete reviewer login twice from fresh app state with no inbox access.
   Force-stop and reopen between runs; verify the same server identity and
   restored session. Also test sign-out and subsequent protected API rejection.
4. Exercise synthetic tenant management, rent/payment history, expenses and
   private documents; check another synthetic landlord cannot read them.
   Test any purchase feature only in its supported store sandbox, without real
   charges. Do not infer subscription entitlement from a successful login.
5. Record device model, Android version, debug build identity, backend/provider
   environment, observed results and redacted evidence here. Only then mark the
   corresponding native rows above passed.

### Permanent reviewer provisioning and secure activation (not performed)

After native development acceptance and **separate explicit production approval**:

1. Register a new dedicated reviewer identity using an owner-controlled
   deliverable mailbox and Clerk's supported verification flow. Complete that
   one-time verification normally; never use a development test address or
   simply mark a production email verified.
2. Give it an independently chosen strong password and a landlord account
   containing only synthetic tenants, payments, expenses and documents. It must
   not be the owner/admin, any customer account, or have access to customer data.
   Set private reviewer/synthetic markers server-side only after verifying the
   identity and data scope. Preserve ordinary account recovery via that mailbox.
3. Implement a reviewed production-specific rollout: an exact account allowlist,
   actual Clerk password verification, eligibility recheck, short-lived single-
   use tickets, TLS, no credential/ticket logging or caching, and **shared**
   per-IP/per-account rate limits across replicas. Use a reliable client-IP
   configuration and an immediate disable/revocation procedure. Do not simply
   remove the current development guards or set a production flag: the current
   implementation deliberately cannot activate in production.
4. Add the approved entry point to the signed Android release without changing
   ordinary customer authentication. Retest the exact production-connected build
   from two fresh installations and after cold restart. Confirm expired/replayed
   tickets, invalid passwords, non-reviewer accounts, sign-out and revoked
   sessions remain rejected.
5. Only after that passes, enter the permanent reusable username/password and
   exact sign-in instructions in Play Console's restricted App access/Sign-in
   details section, not a public listing. Retest after credential rotations.

**Before Google Play submission:** native acceptance, the approved production
rollout and production-build reviewer acceptance all remain outstanding. The
signed Android release/AAB, app signing, store listing, privacy/Data safety and
other applicable Play declarations/testing requirements must also be checked
separately. No claim is made here that billing, general launch readiness or the
Play submission requirements are complete. Automatic deletion and live billing
remain disabled.

Repeat the disposable probe without printing credentials:

```sh
NODE_ENV=development pnpm --filter @workspace/scripts exec tsx ../artifacts/api-server/src/scripts/probe-reviewer-clerk.ts
```

### Optional persistent development fixture

Only when a test build/device is available, supply a newly chosen reviewer
password through Replit Secrets as `REVIEWER_PILOT_PASSWORD`, then run:

```sh
NODE_ENV=development pnpm --filter @workspace/scripts exec tsx ../artifacts/api-server/src/scripts/seed-reviewer-pilot.ts
```

This creates a new synthetic **development** account and prints only its
non-secret username and development configuration. Set the three printed
variables for **development only**, restart the API, then select “Development
reviewer sign-in” on the development app's sign-in screen. Never reuse a personal
or production password. The fixture is deliberately not automatically created
as a persistent account during the disposable test.

## Required native acceptance before any production rollout

There is no Android device/emulator attached to this workspace. A browser mobile
viewport or the HTTP probe is not a substitute. A dedicated Android development
build must use this branch, a development backend and the same Clerk development
instance; preserve package `com.vian.mykirayedar`.

1. Fresh-install that build (or clear all app storage), with no existing session.
2. Select the development reviewer option and enter its configured username and
   independently supplied password. Confirm no email/SMS OTP is requested.
3. Confirm the signed-in landlord screen loads the synthetic tenant and no
   customer or owner records; backend identity must match the fixture.
4. Force-stop and reopen; confirm secure session restoration.
5. Sign out, uninstall/clear data and repeat sign-in from another fresh install.
6. Confirm wrong credentials, owner/customer attempts, removed review markers,
   locked accounts and logout/token invalidation cannot yield reviewer access.

Only after this passes: obtain the owner's explicit approval for production
changes, prepare shared rate limiting and a verified production synthetic
reviewer, test the appropriately configured signed Android build, then enter its
reusable credentials in Play Console. The current pilot cannot be enabled in a
production release, and its development credentials must not be submitted there.

## Full custom-authentication fallback (not implemented)

Replacing Clerk is viable engineering work but unnecessary based on the proven
development ticket flow. It would require:

- A maintained authentication implementation, new credential/session/reset
  storage and a server identity adapter used by every protected route.
- Argon2id (or appropriately configured scrypt), unique random salts, password
  policy, bounded hashing concurrency and shared login/reset rate limits.
- Cryptographically random session tokens, only token hashes stored server-side,
  expiration, rotation/revocation, SecureStore on native, and secure HttpOnly/
  SameSite cookies plus CSRF protection for a cookie-based web session.
- One-use, hashed, expiring password-reset tokens delivered through a verified
  email service, generic responses, recovery audit trails, and session revocation
  after reset. A reliable delivery service must be configured; a free tier is not
  a guarantee of free/unlimited delivery.
- Explicit identity linking after verified existing-account ownership; never
  link an old notebook using only a matching email string.
- Preserve existing landlord IDs, isolation, roles, subscriptions, documents,
  deletion restrictions and history. Do not assume Clerk password hashes can be
  exported: users may need verified re-enrollment/reset.
- Parallel development testing, a controlled rollback path and explicit approval
  before switching any production identity or signing users out.

No custom credential database, account migration or reset-email service was
introduced in this pilot.

## Official references

- [Clerk password verification](https://clerk.com/docs/reference/backend/user/verify-password)
- [Clerk sign-in tickets](https://clerk.com/docs/reference/backend/sign-in-tokens/create-sign-in-token)
- [Expo sign-in, including ticket()](https://clerk.com/docs/expo/reference/objects/sign-in-future)
- [Device Trust](https://clerk.com/docs/guides/secure/device-trust)
- [Replit deployment environment configuration](https://docs.replit.com/features/project-setup/configuration)
