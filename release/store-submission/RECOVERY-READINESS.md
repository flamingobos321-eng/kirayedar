# Production recovery and browser-release readiness

## Earlier recovery snapshot — not clearance

Read-only checks on 29 October 2026 against the published production environment:

- The published origin is `https://my-kiraydar.replit.app`.
- `RECOVERY_LOCKED` is explicitly enabled.
- The configured independent ledger is listable, with zero intent objects.
- Its recovery control is missing (storage returned 404).
- Production has six client accounts, no private-document rows, no account or
  tenant deletion-request rows, and no document/retention audit rows.
- These counts do **not** establish historical backup coverage or authorize
  opening access.
- No production data, recovery-control object, authentication identity, provider
  object or environment setting was changed by these checks.

## Browser release repair

A later live check at 21:08 UTC on 28 October (29 October in India) confirmed
`/sign-up` and its referenced app bundle returned 200, but the Clerk browser
runtime under `/api/__clerk/` returned the recovery gate's 503. The page was
blank because authentication initialization never completed, not because the
signup route was absent.

The new startup fix checks the ordinary recovery-gated health endpoint before
mounting Clerk and shows a bounded loading/unavailable state with retry.
A focused browser check reproduced recovery 503, confirmed no Clerk script or
signup/workspace loaded, confirmed a blocked retry stayed restricted, then
confirmed healthy retry displayed the signup form. This UI change still needs
publication; it does not clear recovery or certify production account creation.

The release build now exports the existing browser app as well as the native
bundles. Sign-in, signup and management routes serve that export; the customer
homepage and API paths are not replaced by an SPA fallback. Missing browser
exports fail explicitly.

Both exporters use the same production API origin, public authentication key
and same-origin Clerk proxy. Server credentials are excluded from the exporter
environment; automatic dotenv loading is disabled. Development keys and
development API hosts remain prohibited by the release checks.

Building these files locally does not publish them, clear recovery, create an
installable native binary, or prove that a reviewer can sign in.

On 29 October 2026, the complete local release build succeeded using the
already published **public** live authentication configuration. The iOS and
Android manifests and bundles and the browser export were produced; all three
bundles pointed to the production backend and same-origin Clerk proxy, with
live rather than development publishable keys. This is not a signed IPA/APK,
a store-test build, a production login test, or a deployment.

## Operator checks before clearance

The API build now packages the existing recovery operator CLI, including a
read-only `status` operation:

```
node dist/operations/recovery.mjs status
node dist/operations/recovery.mjs inspect
node dist/operations/recovery.mjs digest
```

Run these in the **actual production runtime**, through an authorized operator
execution path. Running them in the workspace inspects the workspace's runtime
and database, not production. A shared storage credential does not make the
workspace a production operator environment. Do not copy production connection
strings into source, bypass the gate, or create an unauthenticated recovery endpoint.

Replit does not offer a shell inside an Autoscale deployment. With the owner's
approval, a separate production-only operator console was added at
`/api/operator/recovery/`. The dedicated `RECOVERY_OPERATOR_TOKEN` is present
as a production secret; console availability must be verified on the deployed
revision and cannot be inferred from secret presence alone.
That credential is not the app owner's sign-in,
an Apple/Google key, or a customer password. Do not put it in chat or URLs.

The console accepts **status**, **inspect**, **digest**, and **initialize-locked**
only. It cannot run replay, verify, or open; it cannot lift the
`RECOVERY_LOCKED` setting. Its audit intent is saved independently before a
locked control can be initialized. The operator provides the actual production
fingerprint and an explicit owner approval reference, and an existing control
cannot be overwritten through the console. Ordinary API and Clerk routes still
pass through the unchanged recovery gate. Creating the operator secret or
publishing this repair is not production clearance.

Before using the existing mutating commands:

1. Establish an authorized production execution path and review its target
   fingerprint. The SQL inspection tool provides read-only production access,
   not a production command shell.
2. Supply the explicit owner approval reference and matching production target
   required by the CLI. Initialize the missing control in the **locked** state.
   Preserve the signed-link drain period.
3. Obtain provider-specific backup/restore coverage evidence and independently
   verify historical erasures, including any history not represented in today's
   database or ledger. Do not substitute general provider documentation or a
   successful empty replay for this evidence.
4. Review the existing production demo-cleanup restrictions, including provider
   checkout reconciliation. This report does not establish that cleanup passed.
5. Witness the ledger digest independently. Replay/verify against the correct
   production target, investigate every failure, and review the resulting
   report before authorizing the explicit `open` operation.
6. Only after approved clearance, remove the explicit recovery lock through the
   supported production settings flow and verify runtime access again.
7. Publish the browser repair and validate production authentication plus
   account provisioning. Prepare the native release separately. Verify a
   complimentary landlord reviewer account on a fresh install before submitting
   credentials to Play Console.

**Still blocked:** publishing the startup UI fix, verifying deployed operator
access, recovery-control initialization, independent backup/history evidence, reviewed target-bound
verification/clearance, and the separate native release/reviewer-login checks.
There is no working production reviewer login certified by this report.
