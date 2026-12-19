# Replit-managed recovery: supported evidence and safe development testing

Reviewed 29 October 2026. This is a capability/evidence assessment, not
production recovery clearance or permission to enable deletion.

## Services actually connected to this project

| Component | Project evidence | Identification |
| --- | --- | --- |
| Development database | The API uses `pg`/Drizzle with the runtime `DATABASE_URL`; a non-disclosing endpoint classification returned Helium | Replit-managed PostgreSQL on Helium |
| Production database | Separate successful Replit deployment/database; a read-only production query returned PostgreSQL 16.15 | Replit-managed production PostgreSQL; exact underlying cluster/provider was not independently identified by this query |
| Private documents | `managedStorage.ts` uses the Google Cloud Storage SDK with Replit sidecar authentication and `PRIVATE_OBJECT_DIR` | Replit App Storage, powered by GCS |
| Deletion journal | Production `DELETION_LEDGER_DIR` configured; protected production reads returned zero intents | A separate configured App Storage location, not a verified independent/WORM service |

No connection string, credential or tenant data is included here. The absence
of an installed `neon` extension does not prove a database is not Neon-backed.
Replit's documentation describes current development hosting as Helium and
production database usage through Neon; do not substitute that general
description for a verified cluster identity or ask the owner to obtain a
separate Neon account/report.

## What is available, and where

| Question | Available evidence | Limit / next action |
| --- | --- | --- |
| Database engine | Production SQL confirmed PostgreSQL 16.15 | Engine version is not backup-retention evidence |
| Development recovery | Replit documents checkpoint database rollback, up to seven days | Dashboard checkpoint history shows actual available checkpoints; never restore this shared workspace for a rehearsal |
| Production PITR | Database → production → Settings exposes the retention setting/recovery controls | Docs: Core up to 7 days; Pro/Enterprise up to 28, default 7. This project's selected window and oldest available point have not been read; do not assume the default |
| Scheduled database backups | Database → production → Settings → Advanced → Scheduled backups; “View all backups” lists restore points | Schedule, “Keep backups for” and actual inventory are dashboard settings, not a special provider report. Do not enable/change them without approval |
| Whole-database removal | Replit documents a 7-day soft-delete period, with support-assisted recovery | This is not an individual-row deletion deadline, an App Storage soft-delete setting, or proof of all physical-copy expiry |
| Storage buckets/files | App Storage → bucket selector → Objects; Settings shows bucket ID | This identifies project buckets, not a backup-policy report |
| Anonymous GCS access | Replit guarantees App Storage buckets are private with public access prevention enforced | Accept as a documented managed-service guarantee; it does not prevent an app from exposing files through its own routes or signed URLs |
| Storage data operations | Replit documents app upload/download/list/delete access; project effective-permission tests match | Delete permission is expected, not an IAM misconfiguration to “repair.” Separate buckets alone do not provide independent tamper protection |
| Bucket metadata / IAM reads | Replit explicitly states app calls return 403; these permissions are unavailable to apps | Do not keep retrying, request broad Storage Admin, or ask the owner for a non-existent dashboard IAM report |
| Object versioning, lifecycle and retention policies | Replit states these App Storage controls are unsupported | Do not invent values, infer underlying GCS defaults, or treat unsupported controls as switches the owner must configure |
| Storage encryption at rest | Replit identifies GCS as the provider; Google documents that Cloud Storage always encrypts stored data server-side | This supports the baseline provider encryption guarantee, not a project CMEK configuration, key-access audit or independent backup-expiry measurement |
| Hidden provider copies / physical expiry / exceptional recovery | No project-level App Storage report or recovery UI is documented for these | A targeted Replit support clarification is appropriate; there is no report the owner is expected to download first |

The database dashboard settings can be viewed without changing them. Record
selected values and dated inventory if available, but never export credentials
or customer rows. Managed SQL tools expose data/engine queries, not these
platform retention controls; do not pretend a SQL query inspected them.

### Questions genuinely requiring Replit support

Use the normal [Replit support channel](https://replit.com/support), not the
security-vulnerability mailbox. No request has been sent by this assessment.

- What, if any, provider-held document or database copies remain beyond the
  customer-visible recovery windows, and what expiry/access commitments apply?
- Does App Storage offer any support-assisted recovery after object deletion?
  If so, what is the recovery horizon and how are prior erasures handled?
- Can the provider confirm ledger exclusion from a defined database/document
  restore procedure and offer a supported independent/tamper-resistant design?
  Standard App Storage does not expose custom bucket IAM/WORM controls.
- Where are database encryption/key-access and backup-processing commitments
  documented if the applicable customer-facing terms do not answer them?

Ask for a supported capability/commitment or a written answer, not a fabricated
“backup report,” a custom IAM export assumed to exist, or access to another
Google Cloud project. Do not contact a provider or change infrastructure without
the owner's authorisation.

## Safe development-only recovery rehearsal

**Do not execute a whole-database rollback against this project's shared
development database or production.** Both can contain records that must be
preserved. This assessment did not provision or restore any resource.

1. Create a separate, disposable test project/environment with its own freshly
   provisioned development database and test-only App Storage buckets. Verify
   that its database target and bucket IDs differ from production and this
   workspace. Never copy production database credentials, records or documents.
   App Storage buckets are project-exclusive; create new ones in the test project.
2. Keep the test service quarantined and deletion automation disabled. Use only
   synthetic accounts, random record IDs and a harmless PDF clearly labelled
   “SYNTHETIC RECOVERY TEST.” Use identity test mode/doubles, never a real user's
   identity, KYC, subscription or payment.
3. Run the credential-free suite:
   `pnpm run privacy:check`. On 29 October this passed all 19 tests. It uses
   storage doubles and does not prove actual provider recovery/expiry.
4. **Only inside that disposable environment**, use
   `pnpm run privacy:check:db` to exercise the SQL/service fixtures. These tests
   use synthetic records and storage/identity doubles. They are not a provider
   PITR or file-undelete test. Do not run migrations or these DB-writing tests
   against production.
5. For an actual development checkpoint test, seed only synthetic rows and
   test files, take a checkpoint, then perform an explicitly authorised test
   erasure using the independent journal. Witness its digest outside the
   database/document/code rollback set. Record the real test target and approval;
   do not manufacture a production approval reference.
6. In the **disposable project only**, roll back to the earlier checkpoint with
   “Database” selected under “Additional rollback options.” Rollback can affect
   code as well: preserve the current test tools/evidence outside its scope.
   Never restore/overwrite the independent journal or its external witness.
7. If testing document resurrection, upload a saved copy of the same synthetic
   PDF to the old test path. Explicitly label this as simulated file recovery:
   App Storage does not document a version-history/undelete UI. It is not a real
   provider object restore or evidence that hidden copies have expired.
8. Follow the CLI's exact target/owner-approval requirements for replay and
   verification, while quarantined. Confirm at service level that erased
   identities, IDs and file paths cannot expose resurrected records/bytes.
   Record lock, storage-outage and failed-replay cases. A generic locked 503
   alone is not proof that per-account/file tombstones work.
9. If the provider cannot supply required copy/expiry evidence, verification
   must stay blocked. Never substitute zero soft-deleted copies, a fixture TTL,
   an empty ledger or a fabricated clearance report. **Do not run `open` against
   production**, remove its lock or enable automatic deletion.

Helium checkpoint recovery is not production PITR. A real PITR rehearsal would
need a separately approved, wholly-synthetic disposable deployed target; a
production test is not necessary merely to continue development. The existing
restore-privacy testing task covers the subsequent real-provider rehearsal.

## Current limits and development policy

Financial retention activation and automatic deletion are false in the checked
configuration. No scheduler, deletion worker, production migration, retention
change or clearance was enabled by this assessment. Existing production recovery
restrictions remain unchanged. Application development may continue independently.

The ledger's minimum identifiers, purpose/legal basis, expiry trigger, historical
coverage and provider-compatible independent protection still require approval.
The 90-day backup objective is neither a measured lifetime nor a ledger TTL.
This work does not activate separate financial-retention rules.

## Sources

- [Replit Database](https://docs.replit.com/features/data-and-storage/sql-database)
- [Development and production](https://docs.replit.com/features/data-and-storage/development-and-production)
- [Data recovery](https://docs.replit.com/features/data-and-storage/data-recovery)
- [App Storage: access and settings](https://docs.replit.com/features/data-and-storage/object-storage#access-and-security)
- [Google Cloud Storage encryption](https://cloud.google.com/storage/docs/encryption/default-keys)

These are provider statements, dated project observations and proposed test
instructions respectively; they are deliberately not labelled as performed
production recovery, measured physical expiry or approved clearance.
