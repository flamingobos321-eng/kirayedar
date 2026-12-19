# Tenant documents: consent, review and erasure

## What is available

New cloud uploads require an individual landlord-reported attestation of
informed consent, necessity and explained alternatives. Nothing is prechecked.
The server records the notice version, method, responsible account and time;
this is not a verified tenant signature. Aadhaar is not mandatory. Written,
verbal or digital confirmation can be reported. Identity numbers and document
contents are not copied into the access audit.

Existing cloud documents without recorded evidence need review before ordinary
download or handover/export. Withdrawal is recorded immediately and blocks
ordinary byte access. Reporting consent again cannot override withdrawal.
Previously issued links expire within their configured lifetime; erasure waits
at least ten minutes after freezing the affected scope.

Access audit entries aggregate a document reference, hashed actor reference,
fixed action and hour with a bounded counter. Metadata permission checks,
signed reads, streamed exports and purpose-authorised owner review are counted.
Failure to record access prevents issuing a new read link. This is an access
audit, not an identity-verification service or a claim of statutory compliance.

## Owner review

Open Owner → Deletion reviews → Tenant document reviews (or the direct owner
link). Scan manually, then continue each next batch until the cursor ends.
Scans examine at most 250 documents per request and queue work; they delete
nothing. The queue displays up to 100 cases, oldest unfinished first.

Review candidates include missing/withdrawn consent, document expiry, unlinked
uploads and documents thirty days after confirmed move-out. Invalid, unknown
or future move-out dates remain active; agreement expiry alone is never
move-out. The thirty-day candidate threshold is not an enabled deletion job
or evidence that a legal deadline has been met. There is no background
automatic document-deletion schedule.

An owner records a purpose and lawful basis before restricted review downloads.
This is separate from recording a hold and does not release one. Ordinary
landlord downloads remain restricted during holds and processing. Review links
last 120 seconds, still honour external erasure tombstones and are logged.

Holds require a reason, authorised owner and future review date. Releasing a
hold requires a documented release decision; release merely returns the case
for review, never deletes it automatically. Do not enter identity numbers or
unrelated personal details in review notes.

Closing a document review without erasure requires renewed, unexpired consent
and an actual active linked tenancy. It cannot close a withdrawal or held case.
Erasure instead requires an explicit lawful-basis/no-obligation decision,
freezes the scope, drains outstanding links and must be retried after the drain.
After a storage failure it remains unfinished and restricted for safe retry.

## Tenant removal is not immediate erasure

Landlord tenant deletion now requests a review. The tenant and files remain
until reviewed; local references are not misleadingly cleared on request.
Existing cloud references cannot simply be detached or assigned to another
tenant. During a tenant-level deletion review, changes to that tenant are
restricted; resolve the request through the owner/support process.

Full tenant erasure is blocked by unresolved financial/linked records, a
positive collected-deposit balance, shared file references, missing metadata or
device-only documents. Active/unconfirmed tenancies additionally need a
documented lawful handover/resolution. A documented financial obligation must
be resolved through the separate approved financial process, not by erasing a
payment row or changing a balance to defeat this check. Financial bookkeeping
alone is not a reason to retain KYC: document-only review is a separate scope.

The erasure path records an independent write-ahead intent before deleting any
cloud generations. It then removes private metadata/consent and document
references, and removes the tenant row only for an authorised tenant-level
case. A scoped request never marks the whole landlord account erased.
Related legal holds also block account erasure and restore replay.

Replayed scoped intents remove restored document versions/metadata and tenant
references. Write-ahead protection does not claim completed tenant erasure:
unfinished processing records remain visible for review/retry. A separate
external completion proof, written after physical cleanup and SQL commit,
hides completed erased tenant profiles after restoration. Authorised owner
review metadata remains listable even for restored processing cases carrying
that proof; document bytes still honour the independent file tombstones.
Missing/unavailable recovery storage prevents a completed erasure claim.
These protections depend on the independent ledger and recovery controls being
configured and verified; see RECOVERY_RUNBOOK.md and backup recovery evidence.

## Limits and launch blockers

- Financial category-specific fields, start events, lawful bases and periods
  remain subject to the separate adviser-approval/disabled-configuration gate.
  This work does not activate selective financial retention or deletion.
- Real cloud backup expiry, historical mapping and restore evidence remain
  separate launch blockers. Storage doubles are not provider verification.
- Legacy device-only file references remain; no new device-only KYC uploads are
  offered. Secure export/removal of legacy files needs support and device-owner
  cooperation. The app must not delete an original provider/source file merely
  because it can see a picker URI.
- Native Android/iPhone file-picker and local-cache behaviour still need
  installed-build verification.
- Overdue review notification automation is separate. Scanning is currently
  manual, not a scheduled compliance guarantee.

Published contact for consent withdrawal, export/handover and unresolved
retention reviews: **support@mykiraydar.com**.

## Verification

`pnpm run privacy:check` is credential-free policy/storage-double coverage.
`pnpm run privacy:check:db` uses only uniquely named synthetic development
records, verifies scoped consent/expiry/holds/file cleanup/replay and removes
its fixture rows. Never run these fixtures on production. API/mobile typechecks
and the security gate also apply. No production records are required or changed.
