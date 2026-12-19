# Notebook launch verification

## Product and policy

My Kirayedar is a landlord notebook, not KYC verification or legal management.
The owner confirmed that eligible 30-day deletion includes landlord-entered
rent, deposit and expense notes. An agreement expiry is not confirmed move-out.
Specific holds and actual platform payment evidence remain distinct exceptions.

Automatic deletion remains **disabled**, including the existing financial
retention activation flags. No production erasure or recovery-clearance record
was created by this work.

## Implemented workflow

- Account closure requests retain their original 30-day deadline on retries.
- Explicit acknowledgement of active notebook tenancies is recorded rather
  than inventing a legal handover approval.
- Closed tenants and their stored files use the existing scoped eraser.
  Discovery does not restart the clock after an old confirmed move-out.
- Existing signed-file URLs must drain before irreversible removal.
- Independent erasure intents precede object and identity deletion.
- A failed operation remains pending and retryable, not falsely completed.
- Actual platform financial evidence and specific holds are checked again at
  erasure and restored-record replay. Notebook notes alone do not block either.
- A periodic worker is registered but starts no timer while activation is off.
  Execution also requires the existing recovery protection to permit work.
- Default owner review no longer selects a legal hold. Financial policy details
  are behind an explicit exceptions control.

`pnpm privacy:deletion:batch --owner=<app-owner-id>` is read-only by default.
`--execute` refuses to proceed while activation is disabled.
Do not activate it merely because the development tests pass.

## Development verification

`pnpm privacy:check:isolated` copies **schema only** into a uniquely named
temporary schema on the actual development PostgreSQL service. No customer
rows are copied. Test connections use only that schema in their search path;
it is dropped in a finally block.

The synthetic suites exercise account and scoped deletion, failed identity/
storage operations, signed-link draining, retry, preservation of unrelated
records, holds, genuine platform financial evidence, and restored-record
replay. Identity and deletion-journal/storage failure fixtures are test doubles.
They are not real Clerk account deletion or provider backup-restore evidence.

The real App Storage probe on 2026-10-28 at 22:57 UTC passed:

- Upload and exact byte read-back.
- Delete followed by object-absence check.
- Synthetic resurrection by uploading the same bytes again.
- Final deletion and confirmed absence.

Only a newly generated synthetic object was touched. Re-upload is explicitly
a **restore simulation**, not GCS undelete, Replit PITR or a provider backup
restore. Hidden-copy expiry was not verified.

## Provider evidence and remaining gaps

See [Replit managed recovery](replit-managed-recovery.md) for actual service
identification, dashboard locations, official sources and the safe rehearsal.

- PostgreSQL development testing used the project's actual configured service.
- Replit App Storage is GCS-backed; real object operations succeeded.
- Replit documents database checkpoint/PITR recovery and backup settings:
  https://docs.replit.com/features/data-and-storage/data-recovery
- Replit documents supported App Storage access and unsupported bucket
  administration/retention controls:
  https://docs.replit.com/features/data-and-storage/object-storage
- No production dashboard-selected recovery window, actual managed-backup
  restore, hidden-copy expiry, or independently protected ledger policy was
  certified by these tests. Do not ask for nonexistent downloadable reports.
- A real managed-backup restore must use an isolated development target with
  synthetic fixtures, not roll back the shared development or production DB.

## Android / iPhone acceptance

**Not completed.** The supplied TestFlight screenshot proves an auth-unavailable
screen renders, not successful sign-in. Production recovery restrictions still
block sign-in. Browser, database and simulated provider tests cannot substitute
for signed-in native tenant/rent/document/account-deletion acceptance.

Real StoreKit/Google purchase, cold-start entitlement, restore, capacity and
renewal/cancellation transactions remain unverified. The native-purchase and
signed-iPhone handoffs must supply the actual current native build. Live billing
must remain disabled; do not submit a public store release.

**Current publication scope:** Custom backup-clearance reports, hidden-copy
expiry reports and owner recovery references are not prerequisites to ordinary
notebook launch. Managed-provider recovery findings above remain honest limits
on what was verified, not instructions to invent evidence. See
[the current publication checklist](../PUBLICATION_CHECKLIST.md).

**Launch readiness: native signed-in acceptance and a checked deployment remain
outstanding. Automatic deletion must stay off until its own acceptance is complete.**
