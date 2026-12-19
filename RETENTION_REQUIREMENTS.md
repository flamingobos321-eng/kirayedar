# My Kiraydar retention requirements — India

## Status: launch blocker, not a configured retention schedule

The owner's latest instruction is to prepare a separate disabled financial
configuration, not to activate proposed rules. See
[financial configuration](legal/financial-retention-configuration.md) for the six
unapproved categories, erasure gate, restricted-review state, durable audit and
separate launch blockers. No further agreement/tenancy changes are authorised.

The owner approved the interim financial policy and tenant-document policy on
2026-10-28. These approvals establish purposes, minimisation and safeguards.
They **do not establish category-specific retention periods, start triggers or
legal bases**. The owner supplied a version 0.1 PDF with a completed approval
record. Its latest revision provides 11-month periods for rent/deposit, expenses
and platform subscriptions, but no complete financial start-trigger/expiry-action
rules. The owner clarified that the rental agreement is normally 11 months from
the agreement date, extendable to longer terms, with documents kept for the
actual tenancy period. This is not a financial retention/deletion deadline. See
[the source review](legal/retention-schedule-review.md) for the exact conflicts,
document fingerprint and verification results. Do not substitute a value for
missing configuration; obtain a corrected final table or specific approved addendum.

Automatic selective financial retention and automatic post-tenancy document
retention must remain disabled. Do not interpret an account deletion request as
permission to retain an entire account, or an expired lease as proof of move-out.
Do not mark this launch blocker resolved on the basis of these interim policies.

## Approved interim financial policy

- Categories: subscription invoices, payments, refunds and billing records;
  rent-payment history and outstanding rent; security-deposit transactions;
  expenses and associated financial transactions; records under documented
  legal obligations or holds.
- Keep only fields necessary for the applicable purpose: transaction reference,
  date, amount, type, payment status and required invoice details are examples,
  not permission to copy every field into an archive. Retain names/account
  identifiers only where necessary.
- Do not retain Aadhaar/PAN document copies, KYC uploads, identity-document
  numbers or unrelated tenant information solely for financial recordkeeping.
- Each hold requires a documented reason, responsible authorised administrator,
  review date and release decision. Review periodically and release when no
  longer necessary. A generic hold flag does not establish a lawful basis.
- After account deletion, retained records must be restricted to specifically
  authorised administrators, with access logged. Never use them for marketing
  or unrelated product purposes.
- When deletion is authorised and no retention obligation remains, erase personal
  data/documents. Apply the documented backup-expiry policy and replay deletions
  after restoration; the operational targets are not verified guarantees.

## Approved tenant-document policy

- Purpose: legitimate tenancy management, identification, security and handling
  potential disputes or legal incidents, subject to applicable law.
- During tenancy, retain documents only where necessary, transparent and
  supported by appropriate consent or another lawful basis. Access is limited
  to the landlord responsible for the tenant and authorised personnel.
- After move-out, use a defined, justified period or an identified obligation
  relating to a claim, dispute, investigation or other legal requirement.
  Delete or anonymise when no longer necessary and no lawful requirement applies.
  Possible future usefulness is not a basis for unlimited retention.
- On landlord account deletion, identify active tenancies and explain the
  consequences. Do not automatically erase documents where continued retention
  is lawful and necessary. Arrange secure export/handover or an approved
  restricted-retention process before authorising erasure. Equally, an active
  tenancy alone does not authorise the service to retain documents indefinitely.
- Collect only genuinely needed documents; avoid unnecessary Aadhaar collection.
  Keep files private, enforce tenant/landlord access boundaries, log authorised
  access and securely delete when retention ends. No unrelated use.
- Obtain Indian legal advice before enabling automatic post-move-out retention.

## Adviser approval still needed

For each row, supply the exact minimum field list, duration, start trigger and
legal basis, including whose obligation applies (landlord or service operator).
An ordinary tenancy purpose is not automatically a post-account-deletion basis.

| Category | Minimum retained fields | Duration | Start trigger | Legal basis / responsible party |
| --- | --- | --- | --- | --- |
| Subscription invoices/payments/refunds | Pending | Pending | Pending | Pending |
| Rent payments/outstanding rent | Pending | Pending | Pending | Pending |
| Security-deposit transactions | Pending | Pending | Pending | Pending |
| Expenses/related transactions | Pending | Pending | Pending | Pending |
| Post-move-out agreements and identity documents | Pending | Pending | Pending | Pending |

For holds, approve the case-specific documentation, reviewer, review deadline,
release authority/decision and treatment on release. A missed review date must
escalate for review, not automatically erase evidence or renew a hold forever.

## Current implementation and gaps

- Account deletion is a reviewed request, not immediate automatic erasure.
  Held/processing accounts are blocked from ordinary product/document routes.
  The restriction explicitly allows billing reads and cancellation; the
  cancellation service does not require an active product subscription.
  This was checked in code, not by contacting a real billing provider.
- Holds now require a reason/legal basis, scope/categories and minimum data,
  release criteria, an authenticated owner administrator
  (recorded server-side) and a future review timestamp. Review dates appear in
  the owner queue, with overdue warnings. Release requires a documented decision
  and returns the case to review, not automatic erasure or product reactivation.
  Hold/release history is private to owner reviewers. Case-sensitive notes and
  actor bindings are removed on completed erasure rather than retained without
  an approved schedule. Authorised review/document/export access emits minimal
  audit events without document contents, signed URLs or identity numbers.
- No selective compliance archive or category-expiry worker is implemented.
  There are therefore no post-deletion retained financial records to certify
  as audited or inaccessible to ordinary routes.
- Tenant records now include a confirmed move-out date. Blank, invalid or future
  dates are protected as active/unconfirmed; lease expiry does not imply move-out.
  Landlords see the tenancy/document review before submitting deletion and must
  acknowledge active-tenancy consequences. The server independently checks it.
  Before freezing an account with active/unconfirmed tenancies, the administrator
  must document secure handover or the lawful case-specific no-retention result.
- Requested cases can export account rental records and separate tenant-scoped
  agreements/KYC/rental records as authenticated streamed `.tar.gz` archives.
  No permanent/public archive URL is created. Device-only/missing documents
  fail explicitly instead of silently producing a partial export. A delivered
  download is not proof of recipient handover or a legal retention basis.
  Held/processing cases cannot export. Native sharing removes its temporary
  cache file; exported copies chosen by the user remain their responsibility.
  Exports are capped at 60 MB of document bytes plus 5 MB of JSON and two minutes.
- There is no automatic reminder/escalation delivery service for overdue holds.
  The administrator must review the queue regularly. Audit-log storage lifetime,
  post-deletion compliance access and expiry cannot be certified until the
  approved schedule and operational logging arrangements are available.
- Backup expiry/restoration, consent and expired-KYC review have separate launch
  work. These policies do not certify those mechanisms.

Only additive development-schema changes were applied for these controls.
Implementation/tests must not change existing production records or contact
real payment providers. The developer checks are not approval to publish.
