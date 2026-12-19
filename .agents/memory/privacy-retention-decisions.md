---
name: Privacy retention decisions
description: Owner-approved scope and unresolved legal requirements for account deletion.
---

My Kirayedar is a simple digital notebook for landlords, not a KYC verification
or legal management platform. Simplify unnecessary legal-hold dashboards,
recovery-clearance forms and complex compliance workflows while preserving
essential privacy, security and data-deletion safeguards. Use synthetic data for
destructive tests and keep production automatic deletion disabled until testing
is complete.

**Why:** The owner explicitly clarified the product and launch scope.

**How to apply:** Reuse existing notebook features; do not add compliance
requirements merely because landlords enter rent/deposit notes. Distinguish
eligible notebook data from an actual documented retention exception. Do not
invent legal approval, provider reports or native-device test evidence.

Deletion is a reviewed request, not unconditional immediate erasure. The owner
approved interim financial categories and minimisation principles, but exact
minimum field lists, legal bases, start triggers and category-specific periods
must match the latest supplied schedule exactly. Refer to
legal/retention-schedule-review.md rather than reusing an earlier draft's values.
Require explicit start triggers and expiry actions; never infer these from a
signature, general tax advice or a review-only period.
Automatic selective retention stays disabled
and this remains a launch blocker. See RETENTION_REQUIREMENTS.md for the policies
and adviser-approval table. No KYC copy may be kept solely for convenience.

The owner-supplied policy effective 2026-10-28 gives thirty-day ceilings for
eligible records after confirmed tenancy/account closure, with lawful-obligation
and legal-hold exceptions. Agreement expiry is explicitly not move-out. It does
not supply the missing category-specific financial fields and legal bases or
verify backup infrastructure; it must not silently activate financial deletion.

**Why:** A general policy labelled approved is not the complete configured
financial schedule or evidence that storage backups meet its deadlines.

The owner explicitly chose **Prepare disabled configuration** for this policy.
Record its confirmed-closure events and thirty-day maximum eligible-deletion
window as source instructions, not as approval for a fixed minimum financial
retention period or automatic execution.

**How to apply:** Use actual confirmed closure for review candidates, keep
automatic financial actions disabled until the precise approval gate is met,
and distinguish manual review from a working scheduled deletion guarantee.

**Why:** The owner approved principles but required confirmation against applicable
Indian legal/accounting requirements before launch.

**How to apply:** Require documented retention clearance or a restricted legal
hold before erasure; do not describe an unresolved hold as completed deletion.
Acknowledgement within 3 business days, completion within 15 calendar days and
backup expiry targeted within 90 days are approved internal targets, not statutory
deadlines or evidence that infrastructure achieves them. Refer to the approved
policy and operations document before changing these disclosures.

The owner also approved purpose-limited tenant-document retention during tenancy,
subject to necessity and consent/another lawful basis. After move-out, a defined
justified period or specific legal obligation is required; no indefinite storage.
On landlord account deletion, review active tenancies and explain consequences:
where retention is lawful and necessary, arrange secure export/handover or an
approved restricted process before erasure. Active tenancy alone does not
authorise indefinite service-side retention.

**Why:** The owner's tenant-document policy explicitly requires legal review
before automatic post-tenancy retention. Financial recordkeeping must not be
used as a reason to retain identity-document copies or unrelated tenant data.

**How to apply:** Holds require a documented reason, responsible authorised
administrator, review date and release decision. Post-deletion retained access
must be specifically authorised and logged, never available for marketing or
unrelated product use. Treat export, retention and backup requirements as
requirements until independently implemented and verified.

The standard agreement term is 11 months from the agreement date and can be
extended to longer terms, including years. Tenant documents are kept by the
landlord for the actual agreement/tenancy period. Do not treat the original
11-month term as proof of move-out or an instruction to erase documents.

**Why:** The owner clarified that "11 months" refers to the rental agreement,
not a complete financial-record retention schedule.

**How to apply:** Respect extensions and confirmed tenancy status. Keep
post-tenancy/post-deletion retention configuration separate; do not infer
expense or platform-billing retention triggers from the agreement term.

The owner confirmed that the 30-day deletion rule includes landlord-entered
rent, deposit and expense notebook entries. Do not apply a blanket financial
retention barrier to these notes or to audits explained solely by these notes.
Genuine platform invoices/payment evidence, unclassified historic financial
audits and specific recorded holds remain separate exceptions.

**Why:** The owner chose “Include landlord notebook entries” after clarifying
that this product is a notebook, not a legal management platform.

**How to apply:** Apply the same distinction during ordinary deletion and
restored-record replay. Keep production automatic deletion disabled until
testing is complete; do not treat pending exceptions as completed deletion.

An exception allowing billing cancellation during account restriction must
expose only renewal/cancellation state, never the retained billing history,
amounts, payment dates or portal links. A hold or processing transition must not
restore those reads after workspace closure.

**Why:** Preserving cancellation access can otherwise create a side channel
around an owner-only financial-retention boundary.

**How to apply:** Apply the same restricted projection to billing reads and
cancellation responses, including future closure states. Verify actual
authenticated HTTP responses, not only the account-deletion service.
