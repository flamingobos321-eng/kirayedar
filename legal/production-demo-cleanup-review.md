# Production demo-account cleanup review

## Owner-authorised scope

The owner confirmed that the existing landlord accounts are demo accounts and
approved their removal while keeping app-owner access. Apply this to
production only; leave development and the owner account unchanged.

This document is a review record, not proof of completed deletion.

## Read-only inventory

On 28 October 2026, the five landlord accounts own seven tenant records and two
management records (one property and one manually recorded payment).
The owner account owns no tenant or management records.

Production also contains three billing-account records without membership,
paid-through or payment-reference linkage; no billing receipts; no uploaded
private documents; no account/tenant privacy requests; and no document-access
or retention-audit rows.

Three checkout records are incomplete and contain Whop purchase links.
Absence of receipts or membership linkage is not proof that those checkout
links can no longer create a payment.

## Required execution safeguards

1. Keep production recovery-restricted. Recheck the current inventory immediately
   before execution; stop if new accounts, documents, paid records, holds or
   completed purchases have appeared.
2. Resolve each incomplete checkout with the provider before erasure. Do not
   merely mark a local checkout completed or remove its account mapping.
   The existing deletion service intentionally blocks unresolved checkouts.
3. Preserve the owner account and authentication identity. Do not reset the
   database, remove all accounts, alter development or cancel unrelated provider
   subscriptions.
4. Distinguish the owner-confirmed synthetic payment record from actual
   financial transactions. If any actual payment or legal retention obligation
   is found, use the approved financial/deletion review instead of bypassing it.
5. Use an authorised production operator/deletion operation that preserves
   audit and recovery-journal requirements. SQL inspection available to the
   agent is read-only; no production write was performed.
6. Handle sign-in identities separately in the correct Clerk environment.
   Database-row removal alone does not delete identities. Never delete
   development identities or the retained owner identity as a side effect.
7. Verify the five targeted accounts and their authorised dependent records
   are removed, owner access is intact, and recovery/export protection remains.
   Do not report account erasure complete from a database count alone.

## Status

**Blocked, not executed:** pending checkout resolution and an authorised
production write path. No production records, identities or provider objects
were deleted by this review.
