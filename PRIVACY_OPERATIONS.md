> **Current scope:** Ordinary notebook access is independent of optional custom
> recovery clearance. Keep unfinished automatic deletion disabled, preserve
> existing erasure markers and private-access checks, and never request fake
> provider reports. See [PUBLICATION_CHECKLIST.md](PUBLICATION_CHECKLIST.md).

# Privacy and account deletion operations

## Owner-approved policy and outstanding launch work

Financial configuration now lives separately in
`artifacts/api-server/src/config/financial-retention.json`. All six categories
are unapproved; both activation flags are false. See
`legal/financial-retention-configuration.md` for operating instructions.
Financial records block reviewed erasure. Use **Restrict for financial review**
with a responsible reviewer, reason and future review date instead; this closes
workspace access but is not completed deletion. Do not invent a legal hold.

The owner approved additional interim financial and tenant-document requirements
on 2026-10-28. See [RETENTION_REQUIREMENTS.md](RETENTION_REQUIREMENTS.md) for their
scope, the adviser-approval table and the distinction between requirements and
current capabilities. A version 0.1 schedule PDF with an approval record has now
been supplied. Its latest revision specifies 11-month financial periods but no
complete start-trigger/expiry-action rules. The owner clarified the agreement
term as 11 months from its date, extendable; documents remain with the landlord
during the actual tenancy. This does not establish financial expiry rules; see
`legal/retention-schedule-review.md`. Selective retention
stays disabled and launch remains blocked until the missing exact values and
conflicting instructions are resolved.

Public contact: **support@mykiraydar.com**. India is the applicable jurisdiction.
The app and public `/api/account-deletion` and `/api/privacy/information` pages
share the same disclosure source. `/api/privacy` supplies that information to
native screens. These are information pages, not a replacement for the app.
Register the published backend's deletion-information URL in store listings
only after deployment; no production URL is assumed or generated here.

The owner approved:

- Tenant management/rental recordkeeping as the purpose for tenant information,
  agreements, deposits and voluntarily provided KYC; clear informed consent,
  necessity and reasonable alternatives before collection.
- Private access for the managing landlord and specifically authorised support/
  security personnel, no public KYC URLs, no sales/advertising use, no sensitive
  document contents/numbers in logs, and disclosure/safeguards for processors.
- Purpose-limited retention, periodic review of inactive records, consent
  withdrawal and tenant deletion requests, and minimal consent/access/deletion
  audit records.
- Only legally required financial records may remain, minimised and restricted.
  Interim categories and minimisation principles are approved; **exact
  category-specific field lists, legal bases, start triggers and periods are not
  available for configuration. Do not invent a blanket retention period or mark a request
  retention-cleared merely because a subscription ended.**
- Internal targets: acknowledge within 3 business days; aim to complete verified
  requests within 15 calendar days; explain delays/exceptions. These are not
  statutory deadlines or guaranteed SLAs.
- Active-system erasure promptly after authorisation, encrypted backups targeted
  to expire within 90 days, no ordinary backup access, and reapplication of
  outstanding deletions after disaster recovery. **The actual backup lifecycle,
  encryption, restore deletion replay and processor contracts must be verified
  before public launch. These are approved operational requirements, not
  infrastructure guarantees established by this implementation.**

## Intake and identity

Users open Privacy / Delete account from Home or the owner dashboard.
The signed-in request requires typing `DELETE MY ACCOUNT`; its account ID is
always obtained from Clerk, never accepted from the request body.
The request reference persists and repeat submission is idempotent.
Users may instead email the public contact from their registered email.
Support verifies account control or a reasonable additional method; never
request Aadhaar or other sensitive documents solely for deletion.
Do not forward signed document URLs or request private documents by email.

The owner dashboard links to Deletion review. Check it daily for new requests;
there is no automatic acknowledgement email, mail delivery service or scheduler.
The administrator must acknowledge, notify completion/delays and keep necessary
legal-case documentation through the approved support process. The in-app
response is an immediate receipt, not a promise of completed erasure.

## Review and execution

1. Review all relevant legal obligations, record categories and any legal hold.
   Do not export an entire account "just in case." Where compliance retention is
   required, document its legal basis, minimum fields, deadline and review date
   in restricted compliance handling approved by the owner.
   Specifically review ongoing tenancies before authorising document erasure.
   Where continued retention is lawful and necessary, arrange secure handover
   or an approved restricted-retention process first. Neither an active tenancy
   nor a possible future dispute authorises indefinite service-side retention.
   Use the confirmed move-out field, not lease expiry. Unknown move-out remains
   active/unconfirmed. The deletion screen lists those tenancies and requires
   acknowledgement before submission. After submission, before a hold/freeze,
   users can export all rental records and each tenant's document archive.
   Verify the saved copy and recipient handover; an export-delivery event is
   not proof of lawful retention or completed handover. Record that review in
   the administrator's tenancy-resolution field before approval.
2. Choose **Legal hold** and type `REVIEWED` while lawful retention is unresolved.
   The account is paused and ordinary API data/document access is restricted.
   No erasure occurs. Explain the applicable reason and next review date to the
   requester. A hold is temporary case handling, **not** permission for indefinite
   retention of all personal data. Remove unnecessary KYC/fields under an
   approved category-specific procedure; the app deliberately does not guess
   those legal rules or automatically execute partial financial retention.
   The form now requires the reason/legal basis, scope/categories and minimum
   data covered, release criteria and a future review date.
   The authenticated owner is recorded server-side as the responsible authorised
   administrator. The owner queue shows review dates and overdue warnings.
   Reasons and case history are owner-only, not returned to the landlord.
   Use **Release hold** with a documented release decision when no longer needed;
   this returns the case to review and keeps ordinary access paused. It does
   not erase records or silently renew an expired hold. There is no automatic
   escalation mail/scheduler: review the queue regularly.
3. Release any existing hold first. Only choose **No retention required** after a documented legal review
   establishes that all in-app records can be erased (or required minimal
   records have been lawfully separated into restricted compliance handling).
   Do not use this decision to bypass a legal hold. Type `REVIEWED` and complete
   the additional irreversible-action confirmation.
4. First approval commits a processing/frozen state, preventing fresh file links,
   normal data access, new checkout and owner package edits. Previously issued
   upload links last up to 5 minutes and download links up to 2 minutes; wait
   **at least 10 minutes**, then explicitly retry the reviewed action.
5. In-app purchasing/cancellation is removed. Stored external bindings or unfinished checkouts require manual billing review and block erasure; removing billing software is not proof of termination.
    Disconnected providers are not contacted for fresh verification. Resolve
    historical obligations through an authorised provider review; a local access
    expiry or `cancel_at_period_end` is not termination proof. Never mark
    checkouts completed based on elapsed time or delete their bindings to bypass
    the safeguard. There is no unsupported provider checkout revocation
    assumption.
6. The retry removes each account-owned private KYC object, then the Clerk
   identity, then local account/tenant/management/billing data. Metadata and the
   identity binding survive failures for retry; already-missing files or Clerk
   users are safe to retry. **Never manually remove the account row first.**
   No production erasure was exercised during development.
7. Completion retains only an unlinked random reference, status and review/
   completion timestamps, not the user ID/email or document metadata. Notify the
   requester through the verified support channel before discarding any
   temporary case contact details. Do not retain contact details for marketing.
8. The sole app owner cannot request or complete deletion. No self-service
   transfer is implemented: a separately approved ownership transfer must happen
   first. Do not alter `APP_OWNER_EMAIL` or assign a temporary owner merely to
   evade the guard.

## Devices, files and recovery

The explicit **Clear this device and sign out** action signs out, cancels active
queries, clears the query cache, removes only the current user's local document
reference/reminder-preference keys and cancels this app's reminders.
It does not remove source files selected from a user's external document picker
or clear another account's device storage. Server erasure revokes the Clerk
identity/sessions; users should clear other devices too. Previously downloaded
copies cannot be remotely recalled.

If erasure fails, the request remains processing and access remains restricted.
Retry the same request after resolving provider/storage/identity availability;
do not create a second identity or discard its cleanup metadata. Once processing
starts it cannot be changed to a legal hold through the UI, because external
files may already have been removed.

Before restoring a backup, maintain a restricted deletion ledger outside that
backup, replay completed erasures before ordinary access, and verify object
versioning/soft-delete retention against the approved schedule. The unlinked
completion reference alone cannot locate a restored account. No automatic
restore procedure is claimed; launch remains blocked until this operational
mechanism is approved and verified.

## Recovery implementation and evidence

See [RECOVERY_RUNBOOK.md](RECOVERY_RUNBOOK.md) for the independent write-ahead
erasure journal, production maintenance gate and restricted replay CLI.
[Backup evidence](legal/backup-recovery-evidence.md) records a real metadata
inspection denied with 403; actual lifecycle, IAM, encryption and processor
expiry remain unverified. A read-only production recheck on 29 October 2026
confirmed the protected operator channel and continued recovery lock, but
document/ledger policy inspection remains denied. The workspace identity has
reported delete permission on ledger objects; separation alone does not prove
tamper protection. No production infrastructure was changed by these checks.
Earlier descriptions of recovery as wholly unimplemented are superseded by
these staged safeguards, **not** by an assertion that production DR is verified.

The [Replit-managed recovery assessment](legal/replit-managed-recovery.md)
distinguishes supported dashboard controls and documented provider guarantees
from support-only questions. App Storage metadata/IAM 403 is expected, and
versioning/lifecycle/retention controls are unavailable to apps. Do not demand
unavailable owner reports, invent defaults or fabricate clearance. Application
development may continue while production automatic deletion stays disabled;
that does not authorise opening the existing recovery gate.

## Development checks

Schema is applied in development with `pnpm --filter @workspace/db run push`;
the existing post-merge setup runs this too. Production migrations require
separate approval.

```sh
pnpm run typecheck
pnpm --filter @workspace/scripts exec tsx --test ../artifacts/api-server/src/lib/deletionService.test.ts
curl -i http://localhost:80/api/account-deletion
curl -i http://localhost:80/api/account/deletion  # 401 without auth
curl -i http://localhost:80/api/admin/deletions  # 401 without auth
```

Tests create isolated synthetic DB accounts and stub every provider, object
deletion and Clerk deletion. Never run destructive tests against real accounts.
