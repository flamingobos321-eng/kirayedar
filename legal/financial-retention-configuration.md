# Financial retention — disabled configuration

This is a **configuration framework, not an approved retention schedule**.
The owner-supplied approved policy version 1.0 is now recorded as a **disabled
source mapping**, not dismissed as missing. It supplies confirmed account
closure and a thirty-day maximum eligible-deletion window; it does not supply
all category-specific financial/exception rules needed for activation. See
[the current source review](retention-schedule-review.md). The active rule
approval fields remain unset, and both execution flags remain false.
Agreement dates, standard 11-month terms, extensions and tenancy rules are
unchanged. No lease period is copied into financial retention.

## Source of configuration

`artifacts/api-server/src/config/financial-retention.json` separates:

1. Rent payments.
2. Security deposits.
3. Expenses.
4. Subscription invoices.
5. Payment transactions/refunds.
6. Related financial audit records.

Each category has independent `period`, `startEvent`, `requiredFields`,
`legalBasis` and `approval` entries. They are deliberately null/empty, not
provisional defaults. Adviser approval metadata supports a CA/lawyer identity,
qualification, written approval reference/date and source-document SHA-256.
Start events include the actual source field, timezone and approved calendar
convention; they are not inferred from account deletion or agreement dates.
Periods support days, calendar months or calendar years as configuration data.

The configuration is source-controlled, not writable by landlords or an
unreviewed public API. The application rejects either activation flag being
enabled in this release, even if someone supplies apparently complete metadata.
Approval alone does not implement or test an archive/expiry processor.

## Current operational behaviour

- App owner → Deletion review shows the six-category approval status and recent
  audit events. Server-side owner authorisation also protects these endpoints.
- Reviewed erasure is blocked when rent/expense records, positive recorded
  deposits, billing receipts/payment references or related financial audit
  records exist. A reviewer note cannot bypass this protection.
- Inventory is checked before freezing and again before destructive work. A
  provider reconciliation that discovers a financial record also blocks erasure.
- **Restrict for financial review** closes ordinary workspace access without
  deleting data. It requires a documented reason, assigned authenticated owner
  reviewer and future review date. The landlord can see the status/review date,
  not private review notes, held records or the administration audit trail.
- Billing remains available only as a cancellation/status projection during
  restricted review, holds or erasure processing. Both GET billing and POST
  cancellation hide receipts, amounts, payment dates, package/cadence details,
  paid-access dates and billing/history/checkout URLs. Cancellation can still
  be confirmed without returning retained financial records. Responses are
  private/no-store. The landlord screen shows the pending-review label and next
  financial-review date, including overdue status.
- This status is **pending review**, not completed account deletion, an automatic
  legal hold or authority to retain an entire account indefinitely. Resolve it
  promptly with the adviser. Renewals must still be cancelled separately.
- A legal hold still requires a reason, scope/categories and minimum data,
  future review date, responsible administrator and release criteria. Release
  requires a documented decision and does not reopen a financially restricted
  workspace or start erasure.
- Existing reviewed erasure remains available only for eligible accounts with
  no protected financial records and no remaining hold, after tenancy/handover,
  provider termination and expiring-link safeguards. No tenancy rule changed.
- Secure landlord export is available before restriction, under its existing
  authorisation/consent controls. It is not evidence of lawful handover.
- New audit entries record actions, timestamps, authenticated reviewer IDs,
  opaque request references and category counts, not amounts, tenant names,
  KYC contents or copies of documents. The audit journal has no account-cascade
  foreign key and no customer update/delete API. It survives completed erasure.
  This is application-level append-only logging, **not** a certified tamper-proof
  or independently backed-up audit system.

The inventory recognises current plural and legacy singular payment/expense
kinds. A membership reference alone is not treated as proof of a paid transaction;
existing fresh provider-termination checks remain mandatory. Billing receipts
are payment evidence, **not complete provider-issued tax invoices**.

## Required before activation — separate launch blockers

1. Qualified CA/lawyer confirmation of actual periods, start events, minimum
   fields, legal bases and approvals for all six categories.
2. Verified source/extraction mappings, including real provider invoice/tax data
   where legally required. Do not manufacture missing invoice fields.
3. A minimised, restricted compliance archive and reviewed account-deletion
   integration. Current restriction preserves source data pending review; it
   does not complete selective deletion of personal data on financial accounts.
4. Verified expiry calculation, hold-aware release/expiry handling and eligible
   personal-data/document deletion using the actual approved rules. No automatic
   selective deletion or expiry worker is enabled now.
5. Backup expiry, deletion/hold replay after restoration, and audit-log retention/
   operational access approval. The proposed backup target is not proof.
6. Isolated signed-in/native end-to-end verification, and an explicitly reviewed
   production migration/release. No production schema or records were modified.

## Checks performed

Nine pure privacy/configuration tests and four development-fixture HTTP/deletion
tests pass, plus the security/schema gate and workspace type checks. Tests cover
all six categories, missing/duplicate rules, accidental activation, unsafe KYC
fields, unapproved periods, synthetic old financial records, restricted closure,
hold release remaining restricted, audit preservation, eligible erasure and
provider/storage/identity failure recovery. An authenticated-account HTTP test
harness exercises the real billing GET/cancellation handlers through restricted,
held and processing states: receipt data remains in the fixture database but is
absent from every response, while cancellation succeeds. This is not a real
Clerk login/browser test. External services/files are stubbed
and fixture IDs/paths are asserted. These tests do not certify actual approved
expiry rules, backup deletion, a native share sheet or the signed-in UI.
