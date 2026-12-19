---
name: Backup recovery evidence
description: Limits of managed storage inspection and historical erasure replay coverage.
---

## Write-ahead protection is not completion

Do not use an erasure intent as proof that the record has already been deleted.
Keep unfinished processing cases visible and retryable to the authorised owner,
even after an external tombstone has been written. Completed-erasure visibility
needs independent completion evidence, not a status inferred from write-ahead
protection or a potentially restored database snapshot.

**Why:** Physical deletion and SQL cannot commit atomically. A storage failure
after the journal write can leave both a tenant and an unfinished processing
case; treating its intent as completion previously broke the entire review list.

**How to apply:** Verify the failure-after-intent path, including partial file
removal, owner listing, retry and restored older processing states. Restricted
review metadata must remain available without bypassing tombstones on bytes.
Treat the approved 90-day backup expiry as an internal target, not a verified
infrastructure setting or legal deadline.

Never infer the approved deletion scope from restored document rows or links.
The independent authorization must bind document IDs, storage paths and the
tenant associations that were approved before erasure. A changed or unprovable
restored scope requires manual review, not broader automatic deletion.

**Why:** An older snapshot can add or rebind documents while retaining a valid
tenant deletion marker. Checking only the original file paths or an absent
tenant can falsely certify cleanup and leave readable private records.

**How to apply:** Compare the full immutable scope before deleting, check
remaining IDs/paths/references independently, and apply replay protection to
every ordinary list/export/read path. Keep purpose-authorised recovery review
separate; historical journals lacking the binding proof cannot be upgraded by
trusting the snapshot they are meant to verify.

**Why:** Replit explicitly documents bucket metadata/IAM 403 as expected:
these permissions and versioning/lifecycle/retention controls are unavailable
to apps. The supported object operations include delete; this is not a bucket
permission misconfiguration to repair. Neither a
different bucket nor application-level immutable writes prove provider-enforced
rollback protection. Permissions failure and general platform documentation
do not prove actual versioning, soft-delete, encryption, backup age or processor
deletion settings.

**How to apply:** Obtain provider/project-specific evidence before declaring
backup expiry or recovery launch-ready. Check effective data permissions
separately from metadata permissions, scope results to the identity/runtime
actually tested, and do not request unsupported IAM grants. Accept documented
managed-service guarantees for what they actually cover; ask support only
about unexposed copy/expiry or protection capabilities. Workspace
permissions do not prove production permissions or restore-set exclusion.
Distinguish synthetic SQL snapshot and storage-double tests from an actual
provider PITR/object restore rehearsal.

## Owner's evidence and development instructions

Do not ask the owner for a report Replit does not make available. Use available
official provider documentation and actual project settings as evidence where
appropriate. Explain safe development recovery tests using synthetic data.
Continue app development and keep production automatic deletion disabled until
the required safeguards have been verified. Do not fabricate provider reports
or recovery-clearance records.

**Why:** The owner explicitly requested this after an unavailable-report request.

**How to apply:** Use the supported-capability assessment in
`legal/replit-managed-recovery.md`; distinguish dashboard settings, documented
provider guarantees and genuine support-only questions. This instruction does
not authorise bypassing the existing production recovery lock.

Independent replay coverage must address erasures before ledger adoption.

**Why:** Privacy-minimised completed requests deliberately unlink account IDs.
A completion reference alone cannot identify the resurrected subject in an
older backup; a pre-request snapshot may omit even the completion reference.

**How to apply:** Require authorised historical mappings or verified expiry of
all affected backup/copy generations. Never treat an empty journal or absence
of completed requests in a restored database as proof of historical coverage.
Approve the independent identifier ledger's purpose and expiry separately.

Production ledger visibility does not establish production execution authority.

**Why:** Workspace storage credentials can read a production ledger while the
workspace still uses its development database; production SQL inspection is
read-only. Clearance generated there would bind to the wrong database.

**How to apply:** Bind operator verification to the actual production runtime
and its database fingerprint. Never swap database secrets or label a workspace
verification as production clearance merely because storage was reachable.

The recovery maintenance channel must not be treated as a way to open customer
access simply because it runs in production.

**Why:** Autoscale deployments had no production shell for the existing
operator CLI. A narrow protected channel was necessary for target-bound
inspection and locked-control initialization, but the provider backup/history
evidence needed for clearance was still missing.

**How to apply:** Require separate production-only authorization, independent
audit and exact target matching for maintenance. Keep replay, verification and
opening out of the channel until the external recovery evidence and owner
approval are independently reviewed. Ordinary customer and Clerk routes
remain recovery-gated.
