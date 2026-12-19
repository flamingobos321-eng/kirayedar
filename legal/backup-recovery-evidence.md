> **Historical/incident evidence register, not a publishing prerequisite.**
> Replit's internal backups do not require owner-created clearance records or
> unsupported provider-report uploads. Hidden-copy expiry remains unknown
> rather than fabricated. Optional destructive cleanup remains disabled;
> ordinary authentication and notebook access do not depend on this register.

# Backup and processor verification — NOT launch approval

## Evidence collected on 28 October 2026

- Deployment-service inspection now confirms a successful public autoscale
  deployment and a production database. The process startup probe returns 200;
  customer/account and ordinary health routes return recovery-restricted 503
  with no-store responses. Production remains explicitly recovery-locked.
  No production restore, erasure or account-access opening was performed.
- Read-only investigation found matching account, tenant and billing-account
  identifier fingerprints in development and production. The first deployment
  build log explicitly records successful copying of development data into
  production at 2026-10-28 15:21:40 UTC. This establishes the data-transfer
  mechanism, not why the publish option was enabled. The owner reports not
  selecting data copying. Do not infer that every copied record is disposable;
  preserve records pending authorised cleanup review.
- The read-only `recovery.ts inspect` command attempted bucket metadata access
  using the existing managed App Storage credentials. At
  `2026-10-28T10:28:51.905Z` it returned HTTP **403**. Consequently the actual
  bucket's versioning, soft-delete duration, lifecycle, retention lock,
  encryption configuration and IAM policy are **unverified**, not disabled.
- The owner subsequently created a recovery bucket and saved
  `DELETION_LEDGER_DIR` in the production environment. A read-only probe of that
  configured location using workspace managed credentials confirmed a different
  bucket from the configured tenant-document bucket and successful object-list
  access. The ledger prefix was empty and `control.json` was absent. No objects
  were created or deleted. This verifies location separation and workspace read
  access only: production-runtime permissions, write access, restore-set
  exclusion, independent-journal operation and recovery clearance remain
  unverified. No recovery gate was opened.
- Official platform documentation was consulted:
  [data recovery](https://docs.replit.com/features/data-and-storage/data-recovery),
  [development and production databases](https://docs.replit.com/features/data-and-storage/development-and-production),
  [App Storage](https://docs.replit.com/features/data-and-storage/object-storage),
  [security](https://docs.replit.com/legal-and-security-info/security).
  Platform descriptions of database recovery windows and managed encryption are
  not evidence of this project's actual backup inventory or expiry settings.
  Development checkpoints are not production PITR, and database restore does
  not constitute a verified object-storage backup/restore test.

The owner-approved **90 days is a target**, neither a measured infrastructure
setting nor a statutory deadline. Do not infer a seven-day object soft-delete
period or another provider default from a test fixture.

## Production recheck — 29 October 2026 (IST)

These are read-only observations, not approval or recovery clearance. The
runtime inspection timestamp was `2026-10-28T21:51:32.859Z` (29 October IST).

- The deployment service reports a successful, public autoscale deployment at
  `https://my-kiraydar.replit.app`. Older statements that no published backend
  exists are superseded. Successful publication is not customer-launch approval.
- Production configuration includes `DELETION_LEDGER_DIR` and
  `RECOVERY_LOCKED=true`; the dedicated operator secret exists. No secret values
  were returned or recorded.
- Actual production HTTP observations: `/api/startupz` **200**;
  `/api/healthz` and `/api/account/profile` **503**, all with `Cache-Control:
  no-store`. The static operator console is **200**; its status action without
  authorization is **401**.
- Authenticated, read-only production operator status reports
  `explicitlyLocked=true`, `controlState=unavailable`, `intentCount=0` and
  `customerAccessAllowed=false`. The safe status response does not distinguish
  a missing, malformed or unreadable control; do not initialize over it blindly.
  The runtime target fingerprint is
  `36e7b77e0fbfdaf3c500d4ee8cb29a03299f4710aca3992b7aabfa3cfb7fd3ac`.
- Production document-bucket metadata inspection again returns **403**. The
  runtime reports metadata/access/encryption/backup-expiry/processor-deletion
  verification as false or unknown. No provider defaults were substituted.
- The production runtime computed the empty-intent digest
  `4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945`.
  This record is in the workspace, not an independently witnessed incident
  record. An empty intent set does **not** establish historical deletion coverage.
- The managed production SQL query service refused access because authenticated
  user context was unavailable. No query results were obtained; this is not
  evidence of an empty database, missing database or absence of past deletions.

Separate provider probes at `2026-10-28T21:53:29Z`–`21:53:36Z` used the
**workspace managed-storage identity**, not the production runtime identity:

| Observation | Configured production ledger bucket | Workspace document bucket |
| --- | --- | --- |
| Bucket metadata | 403; actual settings unknown | Not repeated in this workspace probe |
| Bucket IAM policy | 403; bindings/operators unknown | 403; bindings/operators unknown |
| Effective object get/list/create/delete permissions | All reported true | All reported true |
| Effective bucket metadata/IAM-read permissions | Both reported false | Both reported false |
| Anonymous JSON API prefix listing | 401 | 401 |

The configured production ledger bucket differs from the **workspace** document
bucket. This does not independently confirm the production document bucket or
any restore-set exclusions. Effective-permission tests are advisory reports for
the tested identity; no create/delete operation was attempted. In particular,
workspace delete permission on ledger objects means that application-level
immutable writes are not evidence of provider-enforced immutability. Production
write/delete permissions, authorised operator identities and rollback protection
remain unverified. Denial of these two anonymous listing requests is not proof
that every object-read path, public grant or ordinary-user access is denied.

No control initialization, IAM change, lifecycle/retention change, restore,
replay, erasure, production migration, publication or access-opening operation
was performed in this recheck.

## Verification register

### Provider-capability correction — 29 October 2026

The [managed-service assessment](replit-managed-recovery.md) supersedes requests
for unavailable bucket-policy reports or app-level metadata/IAM read grants.
Replit explicitly documents App Storage metadata/IAM 403 responses as expected;
apps cannot read/change those settings. Versioning, lifecycle and retention
controls are unsupported. These are provider capability limits, not evidence
that the owner configured insecure settings or needs to grant Storage Admin.

Accept Replit's documented private-bucket/public-access-prevention guarantee
and GCS's documented baseline encryption guarantee as provider evidence, labelled
as such. They do not establish application-route privacy, independent ledger
protection or hidden-copy expiry. Actual database PITR/scheduled-backup selections
are available in the Database dashboard; undocumented internal copy/expiry
questions belong in a focused support inquiry, not a demand for an unavailable
owner report. The project's selected settings remain unread, not defaulted.

A subsequent explicitly requested read-only production SQL query succeeded and
returned PostgreSQL **16.15**. The earlier authentication-context refusal is
historical, not a continuing assertion that production SQL is inaccessible.
Workspace endpoint classification identified development **Helium** without
disclosing a connection string. No rows or infrastructure settings were changed.

| System | Implemented active-system handling | Outstanding evidence |
| --- | --- | --- |
| Replit PostgreSQL | Reviewed account erasure; FK cascades; privacy audit; restricted recovery replay | Actual production PITR/scheduled/manual/export/checkpoint copies, oldest recoverable age, encryption/key access, restore authority, expiry and support deletion commitments |
| App Storage | Private document access; write-ahead tombstones; refusal of tombstoned reads/uploads/exports; documented managed private-bucket/PAP and GCS baseline encryption guarantees | Supported application access tests, export/copy inventory and support-only hidden-copy/exceptional-recovery commitments; unsupported bucket controls are not owner dashboard tasks |
| Independent erasure ledger | Separate-bucket adapter, immutable application writes, no client HTTP route, recovery lock and CAS control, hash-addressed reports | Owner-approved, provider-compatible protection outside every restore set; standard App Storage grants app object deletion and does not expose custom IAM/WORM controls; identifier purpose/expiry and historical coverage remain unapproved |
| Clerk | Reviewed identity deletion, retry on failure, idempotent missing identity | Session/identity backup expiry and downstream processor deletion confirmation; not independently verified by an API 404 |
| Historical external billing references; Apple/Google purchases remain disabled | Retained external bindings or unfinished checkouts block erasure for manual billing review; removing provider software does not prove termination | Confirm applicable processor inventory, financial retention, minimal identifiers, backup expiry/access and deletion/restore commitments; this work does not erase provider financial records |
| Device/export recipients | Existing device cleanup and approved handover | Already downloaded copies cannot be remotely recalled; contractual/operational handling must be explained to recipients |

Do not use recovery replay to bypass an active hold, pending financial review,
unapproved financial-retention rules, live subscription or unresolved checkout.

## What the automated rehearsal does and does not prove

Credential-free checks exercise generation preconditions, ledger conflicts and
outage handling, journal truncation/digest mismatch, lock/drain checks, changed
epochs, production HTTP maintenance gating and positive tombstone verification.
The SQL rehearsal creates only random `recovery_test_...` records, snapshots
those rows, erases them, reinserts the synthetic snapshot, and replays erasure
against the real deletion/recovery services. Storage, identity and provider
operations use test doubles. It verifies hold/financial blocking, FK removal,
audit persistence, unexpired-copy refusal and simulated expiry. Its cleanup is
restricted to its own generated identifiers.

Synthetic billing fixtures cannot establish actual provider termination,
payment or financial erasure. Retained external bindings and unfinished
checkouts require manual billing review; disconnected providers are not
contacted for fresh verification. Paid receipts/financial evidence remain
protected by the financial-retention gate.

This is **not** a real provider PITR restore, an App Storage restore/expiry
measurement, or proof of encryption/IAM/processor settings. A successful
`verified_not_open` result is technical replay evidence, not legal or launch
approval. Production remains blocked on the register above and a real,
wholly-synthetic infrastructure rehearsal.

## Required provider and owner evidence before changes or clearance

Use available official provider guarantees and actual project settings for the
questions they answer. Do not require an unavailable report or request
unsupported App Storage metadata/IAM grants. The managed-service assessment
separates dashboard settings from genuinely support-only questions and provides
a safe synthetic development test. This supersedes the earlier proposed
metadata-permission escalation; none was performed.

1. **Production database:** actual PITR window, oldest recoverable point,
   scheduled/manual backups and exports, expiry/deletion behaviour,
   encryption/key access and authorised restore operators. Include copies
   created before the production data copy.
2. **Document and ledger storage:** identify buckets in App Storage; use the
   documented private-bucket/PAP and baseline encryption guarantees. Do not
   request unsupported versioning/lifecycle/retention settings. Use support
   only for unexposed copy/recovery/expiry commitments and a supported protection
   design. Evidence must address expected app-level ledger-delete capability.
3. **Independent ledger:** explicit exclusion from every database/document
   restore set, rollback/tamper controls, responsible operators, approved
   minimum identifiers and purpose/legal basis, and an approved expiry trigger
   tied to the evidenced recoverable-copy horizon. The 90-day backup target is
   not an approved identifier-ledger TTL. Do not choose indefinite retention.
4. **Historical coverage:** an authorised independent mapping for pre-ledger
   erasures, or verified expiry of every affected older copy. Neither empty
   tables/ledger nor reconstructed links from a restored database suffice.
5. **Processors and rehearsal:** applicable identity/store/other processor
   expiry/access/deletion evidence, followed by a separately approved,
   wholly-synthetic real-provider recovery rehearsal.

Attach evidence references, dates, scope and the authorised approval reference
to the restricted operational record. Redact credentials and tenant information
from shared screenshots/reports. Approval for the protected maintenance channel
does not approve these infrastructure changes, ledger retention, financial
retention activation, or opening customer access. Until these requirements are
met, production recovery clearance remains **blocked**, not complete.
Development and credential-free synthetic testing may continue with automatic
deletion disabled. The capability assessment is not a clearance record.
