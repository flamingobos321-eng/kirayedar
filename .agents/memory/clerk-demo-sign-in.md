---
name: Clerk demo and reviewer sign-in
description: Development demo inbox handling and production reviewer-access requirements.
---

For ordinary Clerk email-code demos, use email aliases routed to an inbox the app owner controls. A backend-verified email and password do not guarantee the first sign-in will skip Clerk's client-trust email challenge. The Expo sign-in flow should send and verify that email code instead of treating the pending state as a failed login.

**Why:** The initial `example.com` demo accounts had verified emails and passwords, but could not receive the additional email challenge required on a new device.

**How to apply:** Use deliverable aliases for email-code demos, keep their addresses distinct from the exact owner email, and handle supported email-code verification in the app. Disposable protocol tests may use Clerk's supported development test addresses; these are not production reviewer identities.

## Reviewer-account access prerequisite

Establish working access to the app before asking the owner to create a store
reviewer account. A development browser account is not a verified release
reviewer account.

**Why:** The owner could not follow account-creation instructions because their
iPhone Expo Go version did not match the app, no installable build had been
provided, and the browser root showed the customer website.

**How to apply:** First provide a verified private app entry point or compatible
native build, clearly distinguish development from release access, and keep
store reviewer credentials pending until the actual release environment works.
Do not alter the customer-facing website into an Expo testing page or disable
authentication safeguards to work around missing access.

## Production Google Play reviewer access

A deliverable inbox or a verified email is not sufficient reviewer access when
password sign-in still requires a new-device email challenge. Reviewer access
must work independently of the owner forwarding an OTP.

**Why:** Google Play requires always-available, reusable reviewer credentials
that bypass normal OTP/two-step requirements. The owner encountered another
email challenge when moving from website registration to mobile sign-in.

**How to apply:** Use an isolated synthetic landlord reviewer account and verify
the supported access method on a fresh Android client before claiming it is
ready. Do not invent an account-specific Clerk exemption, add a universal
backdoor, or enable production test mode as a shortcut. Clerk documents
production test mode as highly discouraged; development fixed OTPs are not
ordinary production reviewer credentials.

## No paid-dashboard dependency or unapproved authentication migration

The reviewer solution must not require purchasing Replit Pro solely for managed
Clerk dashboard access. Production authentication stays unchanged until the
alternative is fully tested and the owner explicitly approves migration.

**Why:** The owner explicitly imposed these requirements. Replacing all
authentication would introduce password reset, recovery and identity-linking
risks that are unnecessary if existing supported APIs suffice.

**How to apply:** Prefer evaluating a narrowly scoped, password-authenticated
Clerk trusted-backend ticket flow before proposing a full identity migration.
The connected development tenant accepted this supported API flow without
dashboard access: an ordinary fresh client required another factor while
single-use tickets completed fresh-client sign-in. This is provider-protocol
evidence, not native Android or production acceptance. Preserve the fresh
Android acceptance requirement, synthetic-only account scope, actual password
verification and explicit production approval. Do not describe this as an
undocumented per-account Device Trust setting.

## Workspace environment label is not an application deployment signal

Do not infer that this workspace is a published app merely because
`REPLIT_ENVIRONMENT` says `production`.

**Why:** That label was present in the development workspace alongside Clerk
test credentials. It incorrectly disabled a development-only authentication
probe. Official Replit configuration documentation identifies
`REPLIT_DEPLOYMENT=1` as the published-app signal.

**How to apply:** Use the documented deployment indicator together with explicit
application mode and development-provider checks for development-only tooling.
Do not remove production restrictions or override a production key to make a
test pass.
