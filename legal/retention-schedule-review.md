# Supplied policy review — prepared, execution disabled

## Current source: policy version 1.0

The owner chose **Prepare disabled configuration** for
`attached_assets/approved_1793182588388.docx`, effective 28 October 2026.
SHA-256: `2746ec1eb30571729520b6999b358c7182e2b15a4e2d36ae595fb369a7cb18c0`.

The recorded source mapping is
`artifacts/api-server/src/config/financial-retention-policy-draft.json`, linked
from the financial configuration. It records confirmed account closure as the
financial event and **deletion of eligible records within 30 days**, with
documented legal-obligation/hold exceptions. Thirty days is a maximum deletion
window, not a mandatory minimum period or permission to delete held records.
The document's financial groups are mapped to the app's six categories;
refunds, adjustments and deposit settlements still need precise extraction
mapping rather than invented source records.

Confirmed tenancy closure has its separate tenant-only rule while the landlord
account remains active. Agreement expiry is not move-out. Agreement dates,
extensions and existing tenancy behaviour are unchanged.

The source does not specify category-specific minimum fields, exact legal bases,
exception retention periods/start events, named qualified-adviser approval
reference, actual closure-event storage field, processing timezone/deadline
calculation convention, or verified backup expiry. These remain explicitly
unconfigured. Do not copy statutory bases or periods from an older draft.

Automatic deletion, selective archival and automatic hold release remain
disabled. There are no production migrations or data actions in this change.
The earlier PDF analysis below is historical, **not** the current event/deadline
source. In particular, do not continue treating all closure triggers and
eligible-deletion actions as absent: version 1.0 supplies them.

## Historical revised-PDF review

Historical source: `attached_assets/0_My_Kiraydar_Data_Retention_Schedule_(1)_1793178657328.pdf`

SHA-256: `9580d0ea4e4b8a1f0b88aa388cea7de1a5847124c8cd6648c8ccd20fff4502be`

Version 0.1; approval section dated 28 October 2026. The approval record is
present. This review does not dispute that record; it identifies incomplete
configuration values and conflicting provisional wording within the document.

## Exact configuration gaps

### Owner clarification after the revised PDF

The owner clarified: the standard rental agreement lasts **11 months from the
agreement date**, can be extended for additional months/years, and tenant
documents are kept by the landlord for that actual agreement/tenancy period.
This resolves the agreement's contradictory "11 Months years" unit as 11 months.
It does not authorise automatic erasure at the original agreement end date or
establish a complete post-deletion financial retention schedule.

Treat this clarification as superseding the PDF's ambiguous agreement wording.
Do not interpret the PDF's 11 months **after move-out for review** as a confirmed
post-tenancy deletion period. Confirmed move-out and case-specific review remain
separate from lease expiry. No financial expiry action has been supplied, and
expense/subscription start events remain unspecified.

This revision removes the earlier all-periods provisional warning and supplies
**11 Months** for all three financial categories. Those durations are now
available; do not continue asking for them as though absent. However, these rows
do not supply their start events or expiry actions. The title remains Draft,
section 2 remains Proposed retention schedule, and several other rows explicitly
remain review-only/proposed. Section 5 requires a final approved schedule and
configured categories. Do not invent the missing triggers or turn a review into
an automatic deletion instruction.

| Category | What the source actually specifies | Automation result |
| --- | --- | --- |
| Landlord account | Delete/disable after verified deletion; proposed 90 days for minimum security/audit evidence, subject to review | Disabled; final evidence fields, basis and timing need confirmation |
| Active tenancy profile | While active; proposed **11 months** after move-out/closure **for review only** | Review-only, not automatic erasure |
| Rental agreement | Owner clarified **11 months from agreement date**, extendable; documents kept during actual tenancy | Lease term clarified, not automatic retention expiry |
| KYC | Only while genuinely needed; review at move-out; delete when purpose ends unless documented lawful reason | Case-specific review only; no blanket post-move-out expiry invented |
| Rent/deposit ledger | **11 Months**; financial recordkeeping/claims basis text | Disabled; start event and expiry action absent |
| Landlord expenses | **11 Months**; tax/accounting-obligations basis text | Disabled; start event and expiry action absent |
| Platform subscriptions | **11 Months**; platform billing/tax/accounting/dispute-obligations basis text | Disabled; start event and expiry action absent |
| Support | Proposed 12 months after closure; confirm necessity/period; dispute exceptions | Disabled; final rule/exception handling needs confirmation |
| Security/audit | Proposed 12 months from event for review; security/legal needs may require another period | Disabled; final rule/exception handling needs confirmation |
| Holds | Review every 90 days is a **proposed internal target**, not a statutory deadline; documented scope, administrator and release required | Manual case-specific future review dates; no assumed automatic hold expiry |
| Backups | Proposed rolling expiry within 90 days, subject to provider capability/legal review | Not verified; no backup deletion job or provider guarantee claimed |

The adviser checklist still includes `NA` for category start triggers and other
decisions. Those entries do not supply the missing events/actions. The supplied
purpose/legal-basis text can be recorded verbatim; no new statute or statutory
period is inferred. Do not change 11 months into another period, resolve the
agreement term as a financial expiry action, or infer account deletion
as the start event for every category.

## Implemented independent controls

Active/unconfirmed-tenancy warnings and acknowledgement, confirmed move-out,
authenticated private exports, owner-only reason/scope/minimum-data/review/
release-criteria fields, documented hold release, and no direct held-case
erasure. These are safeguards, not automatic selective financial retention.

## Verification

- Five pure privacy tests pass: unknown/future/invalid move-out protection,
  required hold metadata and future review, release/erasure protections,
  complete synthetic archive bytes/JSON, and safe archive names/size limits.
- Three existing development-fixture deletion tests pass, expanded for
  acknowledgement, reviewer authorisation, hold/release history, billing/file/
  identity failure safety and minimisation of completed-case audit data.
  Providers and file deletion are stubbed and assertions restrict them to
  freshly created synthetic fixture IDs/paths.
- Workspace type checking passes. The security/schema gate is separate.
- Automatic retention expiry, backup expiry/deletion/restore replay, durable
  access-log retention and signed-in native/browser journeys are **not**
  certified by these checks. Automatic expiry cannot be tested against an
  approved rule while the exact rule is absent.
- No existing production records were deleted or altered. The schedule remains
  a launch blocker until a corrected final table or a specific approved addendum
  supplies the missing financial triggers/actions. The owner has clarified the
  agreement term; that is no longer an unanswered unit question.
