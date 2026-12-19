> **Scope:** Advanced incident/deletion recovery only, not a launch checklist.
> Normal sign-in and notebook use must not require these custom reports or
> owner-approved references. Use Replit's managed recovery tools when needed.
> Do not fabricate evidence or roll back production/shared data for a rehearsal.
> Current requirements are in [PUBLICATION_CHECKLIST.md](PUBLICATION_CHECKLIST.md).

# Restricted recovery and deletion replay

**Status:** production recovery gate active; ledger isolation, backup expiry
and real-provider recovery remain unverified and not approved for clearance.
Read [the evidence register](legal/backup-recovery-evidence.md) first.
For supported Replit dashboard controls, documented guarantees, support-only
questions and safe development testing, read
[the managed-service assessment](legal/replit-managed-recovery.md).
Never restore the shared development database or production with test data.

## Design and limitations

The independent journal stores only a reviewed erasure's request reference,
pseudonymous account identifier, freeze time and private object paths. It does
not copy KYC contents/numbers, tenant names, email, amounts or review notes.
This linkage is necessary to find erased records in older backups; an unlinked
completion reference cannot do that. It is still restricted personal data.
Obtain approval of its legal basis and expiry rule; do not invent a 90-day
ledger TTL or retain the mapping indefinitely by default.

`DELETION_LEDGER_DIR` is a private **different bucket** from
`PRIVATE_OBJECT_DIR`, for example `/independent-bucket/my-kiraydar-replay`.
It must be excluded from **all** database/document restore sets and protected
against rollback. A different prefix inside the same document bucket is
rejected. This check alone does not establish IAM, WORM, backup independence or
encryption. Immutable application creates use generation preconditions;
infrastructure administrators may still be able to overwrite/delete them.
Do not enable until the owner approves provisioning and access controls.

Before the first external erasure, the service persists the immutable intent
and per-account/per-file tombstones. Failure blocks erasure and preserves DB
cleanup metadata. Retry is idempotent; a conflicting intent is rejected.
Deleting the live object alone is insufficient: the storage primitive also
enumerates/deletes noncurrent generations, then checks none remain. Soft-delete
residue is not represented as permanently erased.

Production ordinary access requires an independent `control.json` in the
ledger, an open state and a matching hash-addressed clearance report bound to
the runtime database fingerprint. Missing/malformed/unavailable controls fail
closed with no-store 503 responses **before auth, document URLs, webhooks and
customer health/readiness**. The only exception is `/api/startupz`, a
constant process-alive response used by deployment infrastructure; it performs
no database, storage or identity operations and does not grant customer access
or recovery clearance. An erased signed-in subject is separately blocked before account
creation or profile access. Document metadata, signed GET/PUT URLs and streamed
exports reject tombstoned paths, including leading-slash aliases. Dev preview
is unaffected unless explicitly locked; dev erasure still requires the journal.

The application cannot detect an unauthorised in-place database restore solely
from restored rows. **Every restore must use this procedure**, and restore
authority must be restricted operationally. A changed database hostname/name
invalidates the old clearance; in-place restore still requires explicit locking.
Outstanding signed URLs/in-flight requests are not instantly revoked.

## Operator commands

Run only in the intended runtime with its approved connection/ledger settings.
The default action is read-only. Replay, verification and opening customer
access are not available through HTTP.

```sh
pnpm --filter @workspace/scripts exec tsx ../artifacts/api-server/src/operations/recovery.ts inspect
pnpm --filter @workspace/scripts exec tsx ../artifacts/api-server/src/operations/recovery.ts digest
```

`inspect` reports a non-secret database fingerprint and only whitelisted bucket
metadata. A 403 means unknown, not safe defaults. `digest` produces the complete
sorted journal hash. Witness it **outside** the application backup/recovery set
in the restricted incident record. A hash copied from a restored, truncated
journal is not independent evidence.

For Replit App Storage, metadata/IAM 403 is explicitly documented as expected:
apps cannot read or change bucket settings. Do not attempt to “fix” this with
unsupported IAM grants. Documented private-bucket/PAP and baseline encryption
guarantees can supply provider evidence; unsupported versioning/lifecycle/
retention controls are not settings the owner must locate. Hidden provider
copy/expiry questions still need clarification and must not be replaced with
fixture defaults.

### Protected production maintenance

The production-only console at
`https://my-kiraydar.replit.app/api/operator/recovery/` offers dedicated
bearer-authenticated `status`, `inspect` and `digest` reads. Its public HTML
contains no customer records or embedded credential; enter the dedicated
operator credential only in that console, never in chat or a URL. Ordinary
customer credentials do not authorize these operations.

The read-only production recheck on 29 October 2026 confirmed that this channel
works while customer access remains locked. Its target fingerprint is supplied
by the production runtime, not inferred from the workspace database.
Metadata inspection still returns 403; see the evidence register. Runtime status
and a digest do not establish actual backup expiry or historical coverage.

`initialize-locked` is the only HTTP mutation. It requires the exact runtime
target, an explicit owner approval reference, the emergency lock and an
independent audit write, and refuses to replace an existing control. Do not
invoke it without the required infrastructure/access and ledger-retention
approvals. It cannot replay, verify or open customer access.

All state-changing commands require `--approval=OWNER_APPROVAL_REFERENCE` and
`--target=EXPECTED_DATABASE_FINGERPRINT`; these are references, not credentials.
Use the workspace Secrets flow for credentials, never command-line secrets.

## Recovery procedure

1. Obtain owner approval for the incident and proposed infrastructure changes.
   Confirm the affected database, every document bucket/copy, independent
   journal, providers and backup timestamp. Record actual expiry settings and
   evidence. Review legal holds and financial restrictions separately.
2. Use `lock --approval=... --target=...`. It creates a new random epoch with
   compare-and-swap; an unavailable/missing control cannot silently grant
   access. Also set the runtime's emergency `RECOVERY_LOCKED=true` through the
   approved environment flow if necessary. Stop **all API instances/workers**
   and drain/terminate in-flight work. Keep the independent journal intact.
   Webhooks receive 503 and must retry; record the provider's retry window.
3. Wait **at least ten minutes** after locking for issued links to expire.
   Confirm no other service, old deployment or public storage route can bypass
   maintenance. Do not rely solely on changing a DB status in the backup.
4. Witness the complete journal digest and inventory independently. Historical
   erasures predating journal adoption require backfill from an authorised
   source or verified expiry of all affected backups. The CLI rejects completed
   cases missing from the journal, but a pre-case snapshot may omit even those
   cases: that does **not** prove historical coverage.
5. Restore only the approved snapshot into a quarantined target. Restore the
   database AND applicable document copies; **never roll back the independent
   journal/control/report bucket**. Do not restore unrelated accounts during a
   rehearsal. Reinspect the target fingerprint after a new-host restore.
6. Run `replay --approval=... --target=... --ledger=WITNESSED_SHA256`.
   Every account intent is reapplied, including intents whose original DB
   transaction failed after external erasure. It refuses restored holds,
   restricted financial reviews, owner accounts, financial data, fresh-provider
   verification failures, unresolved checkouts, mismatched case bindings and
   unexpected documents. Failures leave ordinary access locked. Do not delete
   protected records or invent approvals to make the command pass.
7. Resolve blocked cases through the authorised review process. A replay does
   not release holds, cancel providers or approve financial retention. Do not
   automatically release a hold just because its review date passed.
8. Run `verify --approval=... --target=... --ledger=...`.
   Verify missing account/document rows, valid independent tombstones and **zero
   live generations and zero soft-deleted copies**. Unknown soft-delete listing
   or unexpired copies block clearance. This intentionally may require provider
   assistance/expiry; do not bypass it with a fake empty result.
9. Record the immutable verification report, approvals, audit evidence and all
   processor/backup checks. Inspect the actual quarantined system: deleted
   accounts must not reopen, old document IDs and paths must not yield bytes,
   and a fresh replica of an expired file must be denied by its tombstone.
   Technical proof alone does not satisfy the external evidence register.
10. Only after explicit owner sign-off run
    `open --approval=... --target=... --ledger=... --confirm=open-after-reviewed-recovery`.
    This **re-verifies** current state and writes clearance with the previously
    observed control generation; stale concurrent operators cannot overwrite it.
    Replay/verify never automatically open access. Clear the emergency runtime
    lock only through the approved environment flow, restart once and check
    health and access. Monitor retries and failures without logging KYC/ledger
    payloads. Any uncertainty: keep locked.

The emergency lock blocks the CLI neither from reading evidence nor completing
offline replay; it remains effective against HTTP traffic even after `open`.
There is no startup DDL or production migration in this implementation.

## Safe automated rehearsal

```sh
pnpm run privacy:check
# Development only; generated synthetic rows, fake cloud/identity/providers:
pnpm --filter @workspace/scripts exec tsx --test \
  ../artifacts/api-server/src/lib/deletionService.test.ts \
  ../artifacts/api-server/src/lib/recoveryReplay.test.ts
```

These tests never restore the whole DB, alter production settings or wait for
real storage expiry. Before launch, repeat the full runbook on an independently
provisioned, wholly-synthetic database and storage target using actual provider
backups and recovered object generations. Record actual expired-copy behaviour,
processor handling and access restrictions; failed/unknown results remain
launch blockers. Reconfirm the journal's authorised retention/expiry only after
the maximum recoverable backup/copy horizon is evidenced.
