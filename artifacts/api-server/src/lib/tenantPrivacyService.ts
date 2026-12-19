import { and, eq, ne, inArray, sql, desc, gt } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { db, tenantsTable, privateDocumentsTable, documentConsentTable, tenantPrivacyRequestsTable,
  documentAccessAuditTable, clientAccountsTable, deletionRequestsTable, managementRecordsTable } from "@workspace/db";
import { BillingError } from "./billingError";
import { CONSENT_NOTICE, consentReviewDue } from "./documentPrivacyGuard";
import { calendarDate } from "./managementPolicy";
import { tenancyIsActive } from "./retentionPolicy";
import { appendRetentionAudit } from "./financialRetentionService";
import { LINK_DRAIN_MS } from "./deletionPolicy";
import { deletePrivateFile } from "./privateStorage";
import { recordErasureIntent, tenantIsErased, tenantHasErasureIntent, completeTenantErasure, readErasureIntent } from "./recoveryLedger";
import type { ErasureIntent } from "./recoveryPolicy";
import { assertRestoredErasureScope } from "./recoveryScope";
import { AttestDocumentConsentBody, ReviewTenantPrivacyCaseBody } from "@workspace/api-zod";

type Executor = Pick<typeof db, "select" | "insert" | "update" | "delete">;
export const tenantPrivacyDependencies = { removeFile: deletePrivateFile, recordIntent: recordErasureIntent };
type Case = typeof tenantPrivacyRequestsTable.$inferSelect;
export async function privacyDocuments(accountId: string, tenantId?: string, documentId?: string, ownerReviewMetadata = false) {
  const all = await db.select().from(privateDocumentsTable).where(eq(privateDocumentsTable.clientId, accountId));
  let ids: Set<string> | undefined;
  if (tenantId) {
    if (!ownerReviewMetadata && await tenantIsErased(tenantId)) throw new BillingError("Tenant was erased.", 404);
    const [tenant] = await db.select().from(tenantsTable).where(and(eq(tenantsTable.id, tenantId), eq(tenantsTable.clientId, accountId)));
    if (!tenant && ownerReviewMetadata) return [];
    if (!tenant) throw new BillingError("Tenant not found.", 404);
    ids = new Set(tenant.documents.map(d => d.documentId).filter((id): id is string => Boolean(id)));
  }
  const selected = all.filter(d => (!ids || ids.has(d.id)) && (!documentId || d.id === documentId));
  const consents = selected.length ? await db.select().from(documentConsentTable).where(inArray(documentConsentTable.documentId, selected.map(d => d.id))) : [];
  return selected.map(d => {
    const c = consents.find(c => c.documentId === d.id);
    return { id: d.id, kind: c?.kind ?? "Existing private document", consentStatus: c?.status ?? "unrecorded",
      recordedAt: c?.recordedAt.toISOString() ?? null, method: c?.method ?? null,
      validUntil: c?.validUntil ?? null, reviewDue: !c || c.status !== "granted" || consentReviewDue(c.validUntil) };
  });
}
export async function caseDto(c: Case, owner = false) {
  return { id: c.id, scope: c.scope, status: c.status, reasonCode: c.reasonCode,
    tenantId: c.tenantId, documentId: c.documentId, requestedAt: c.requestedAt.toISOString(),
    processingAt: c.processingAt?.toISOString() ?? null, completedAt: c.completedAt?.toISOString() ?? null,
    reviewAt: c.reviewAt?.toISOString() ?? null,
    ...(owner ? { reason: c.reason, legalBasis: c.legalBasis, releaseDecision: c.releaseDecision, reviewPurpose: c.reviewPurpose, tenancyResolution: c.tenancyResolution } : {}),
    documents: c.accountId && c.status !== "completed" ? await privacyDocuments(c.accountId, c.scope === "tenant" ? c.tenantId ?? undefined : undefined, c.scope === "document" ? c.documentId ?? undefined : undefined, owner) : [] };
}
export async function listPrivacyCaseDtos(onlyAccountId?: string) {
  const cases = await db.select().from(tenantPrivacyRequestsTable)
    .where(onlyAccountId ? eq(tenantPrivacyRequestsTable.accountId, onlyAccountId) : undefined)
    .orderBy(sql`${tenantPrivacyRequestsTable.status} = 'completed'`, tenantPrivacyRequestsTable.requestedAt).limit(100);
  return Promise.all(cases.map(c => caseDto(c, true)));
}
export async function recordConsent(accountId: string, documentId: string, rawInput: unknown, kind?: string) {
  const input = AttestDocumentConsentBody.parse(rawInput);
  if (input.validUntil && !calendarDate.safeParse(input.validUntil).success) throw new BillingError("Expiry date must be valid YYYY-MM-DD.");
  return db.transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(711110)`);
    const [doc] = await tx.select().from(privateDocumentsTable).where(and(eq(privateDocumentsTable.id, documentId), eq(privateDocumentsTable.clientId, accountId))).for("update");
    if (!doc) throw new BillingError("Document not found.", 404);
    const [account] = await tx.select().from(clientAccountsTable).where(eq(clientAccountsTable.id, accountId));
    if (account?.subscriptionStatus !== "active") throw new BillingError("Paused accounts cannot add consent evidence.", 403);
    const [accountCase] = await tx.select().from(deletionRequestsTable).where(eq(deletionRequestsTable.accountId, accountId));
    if (accountCase && ["hold", "processing", "financial_review"].includes(accountCase.status)) throw new BillingError("Account is restricted for review.", 409);
    const [old] = await tx.select().from(documentConsentTable).where(eq(documentConsentTable.documentId, documentId));
    if (old?.status === "withdrawn") throw new BillingError("Withdrawn consent requires authorised review; a new attestation cannot bypass withdrawal.", 409);
    const cases = await tx.select().from(tenantPrivacyRequestsTable).where(and(eq(tenantPrivacyRequestsTable.accountId, accountId), ne(tenantPrivacyRequestsTable.status, "completed")));
    const tenants = await tx.select().from(tenantsTable).where(eq(tenantsTable.clientId, accountId));
    const linkedIds = tenants.filter(t => t.documents.some(d => d.documentId === documentId)).map(t => t.id);
    if (cases.some(c => ["hold", "processing"].includes(c.status) && (c.documentId === documentId || (c.tenantId && linkedIds.includes(c.tenantId))))) throw new BillingError("Document is restricted for review.", 409);
    await tx.insert(documentConsentTable).values({ documentId, status: "granted", method: input.method, noticeVersion: CONSENT_NOTICE,
      recordedBy: accountId, recordedAt: new Date(), kind: kind ?? old?.kind ?? "Existing private document", validUntil: input.validUntil || null })
      .onConflictDoUpdate({ target: documentConsentTable.documentId, set: { status: "granted", method: input.method,
        recordedAt: new Date(), recordedBy: accountId, noticeVersion: CONSENT_NOTICE, validUntil: input.validUntil || null } });
    await appendRetentionAudit(tx, "document_consent_landlord_attested", accountId, documentId);
  });
}
async function requestInTransaction(tx: Executor, accountId: string, scope: "document" | "tenant", targetId: string, reasonCode: string) {
  const target = scope === "tenant" ? tenantPrivacyRequestsTable.tenantId : tenantPrivacyRequestsTable.documentId;
  const [existing] = await tx.select().from(tenantPrivacyRequestsTable).where(and(eq(target, targetId), eq(tenantPrivacyRequestsTable.scope, scope), ne(tenantPrivacyRequestsTable.status, "completed")));
  if (existing) return existing;
  const [created] = await tx.insert(tenantPrivacyRequestsTable).values({ id: randomUUID(), accountId, scope, reasonCode,
    ...(scope === "tenant" ? { tenantId: targetId } : { documentId: targetId }) }).returning();
  await appendRetentionAudit(tx, scope === "document" ? "document_privacy_review_requested" : "tenant_deletion_requested", accountId, created.id);
  return created;
}
export async function requestTenantErasure(accountId: string, tenantId: string) {
  if (await tenantIsErased(tenantId)) throw new BillingError("Tenant was erased.", 404);
  if (await tenantHasErasureIntent(tenantId)) {
    const [existing] = await db.select().from(tenantPrivacyRequestsTable).where(and(eq(tenantPrivacyRequestsTable.accountId, accountId),
      eq(tenantPrivacyRequestsTable.tenantId, tenantId), eq(tenantPrivacyRequestsTable.scope, "tenant"), eq(tenantPrivacyRequestsTable.status, "processing")));
    if (existing) return existing;
    throw new BillingError("Tenant erasure needs owner recovery review.", 409);
  }
  return db.transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(711110)`);
    const [tenant] = await tx.select().from(tenantsTable).where(and(eq(tenantsTable.id, tenantId), eq(tenantsTable.clientId, accountId))).for("update");
    if (!tenant) throw new BillingError("Tenant not found.", 404);
    return requestInTransaction(tx, accountId, "tenant", tenantId, "tenant_deletion");
  });
}
export async function withdrawConsent(accountId: string, documentId: string) {
  return db.transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(711110)`);
    const [doc] = await tx.select().from(privateDocumentsTable).where(and(eq(privateDocumentsTable.id, documentId), eq(privateDocumentsTable.clientId, accountId))).for("update");
    if (!doc) throw new BillingError("Document not found.", 404);
    await tx.insert(documentConsentTable).values({ documentId, status: "withdrawn", method: "withdrawal_reported",
      noticeVersion: CONSENT_NOTICE, recordedBy: accountId, kind: "Existing private document", withdrawnAt: new Date() })
      .onConflictDoUpdate({ target: documentConsentTable.documentId, set: { status: "withdrawn", withdrawnAt: new Date() } });
    const c = await requestInTransaction(tx, accountId, "document", documentId, "consent_withdrawal");
    await appendRetentionAudit(tx, "document_consent_withdrawn", accountId, c.id);
    return c;
  });
}
async function owner(tx: Executor, actorId: string) {
  const [actor] = await tx.select().from(clientAccountsTable).where(eq(clientAccountsTable.id, actorId));
  if (actor?.role !== "owner") throw new BillingError("Authorised owner required.", 403);
}
async function scopeFiles(tx: Executor, c: Case) {
  if (!c.accountId) throw new BillingError("Case binding missing.");
  const tenants = await tx.select().from(tenantsTable).where(eq(tenantsTable.clientId, c.accountId));
  const tenant = tenants.find(t => t.id === c.tenantId);
  if (c.scope === "tenant" && !tenant) throw new BillingError("Tenant needs recovery.");
  const all = await tx.select().from(privateDocumentsTable).where(eq(privateDocumentsTable.clientId, c.accountId));
  const ids = new Set(tenant?.documents.map(d => d.documentId).filter(Boolean));
  const files = all.filter(d => c.scope === "document" ? d.id === c.documentId : ids.has(d.id));
  if (c.scope === "tenant" && files.length !== ids.size) throw new BillingError("Some referenced private documents are missing. Resolve recovery before deletion.", 409);
  if (c.scope === "document" && files.length !== 1) throw new BillingError("Document needs recovery.");
  if (c.scope === "tenant" && tenants.some(t => t.id !== tenant!.id && t.documents.some(d => ids.has(d.documentId)))) {
    throw new BillingError("A document is shared with another tenant; resolve its lawful ownership before deletion.", 409);
  }
  return { files, tenants, tenant };
}
async function protectScope(tx: Executor, c: Case) {
  const [accountCase] = await tx.select().from(deletionRequestsTable).where(eq(deletionRequestsTable.accountId, c.accountId!));
  if (accountCase && ["hold", "processing"].includes(accountCase.status)) throw new BillingError("Account legal hold/erasure blocks this separate workflow.", 409);
  const others = await tx.select().from(tenantPrivacyRequestsTable).where(and(eq(tenantPrivacyRequestsTable.accountId, c.accountId!), eq(tenantPrivacyRequestsTable.status, "hold")));
  const { files, tenant, tenants } = await scopeFiles(tx, c);
  if (others.some(h => h.id !== c.id && (h.scope === "tenant"
    ? (c.scope === "tenant" ? h.tenantId === c.tenantId : tenants.some(t => t.id === h.tenantId && t.documents.some(d => d.documentId === c.documentId)))
    : files.some(d => d.id === h.documentId)))) throw new BillingError("A documented related hold protects this scope.", 409);
  if (c.scope === "tenant") {
    // These are landlord notebook entries, not platform invoices. Specific
    // holds were checked above; remove eligible notes with their tenant.
    if (tenant!.documents.some(d => !d.documentId)) throw new BillingError("Device-only documents need a documented secure handover/removal process through support before full tenant deletion.", 409);
  }
  return { files, tenant, tenants };
}
export async function reviewPrivacyCase(id: string, actorId: string, input: {
  decision: string; reason: string; legalBasis?: string; reviewAt?: Date | string; releaseDecision?: string; tenancyResolution?: string;
}) {
  input = ReviewTenantPrivacyCaseBody.parse(input);
  const frozen = await db.transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(711110)`);
    await owner(tx, actorId);
    const [c] = await tx.select().from(tenantPrivacyRequestsTable).where(eq(tenantPrivacyRequestsTable.id, id)).for("update");
    if (!c) throw new BillingError("Review not found.", 404);
    if (c.status === "completed") return c;
    if (c.status === "processing" && input.decision !== "approve_erasure") throw new BillingError("Erasure started; only a safe retry is allowed.", 409);
    if (input.decision === "hold") {
      if (c.status === "processing") throw new BillingError("Erasure started; resolve recovery rather than invent a new hold.", 409);
      if (!input.reviewAt || !Number.isFinite(new Date(input.reviewAt).getTime()) || new Date(input.reviewAt).getTime() <= Date.now()) throw new BillingError("A future hold review date is required.");
    } else if (input.decision === "release_hold") {
      if (c.status !== "hold" || !input.releaseDecision) throw new BillingError("Existing hold and documented release decision required.");
    } else {
      if (c.status === "hold" && input.decision !== "record_review_purpose") throw new BillingError("Release the hold with a documented decision first.", 409);
      if (!input.legalBasis) throw new BillingError("Document the applicable lawful basis and no-retention decision; do not infer it from a deadline.");
      if (input.decision === "approve_erasure") {
        const scope = await protectScope(tx, c);
        if (scope.tenant && tenancyIsActive(scope.tenant.moveOutDate) && !(c.tenancyResolution || input.tenancyResolution)) {
          throw new BillingError("Active/unconfirmed tenancy requires a documented lawful handover/resolution; agreement expiry is not move-out.", 409);
        }
      }
      if (input.decision === "close_review") {
        if (c.scope !== "document") throw new BillingError("Only resolved document reviews can be closed without erasure.", 409);
        const [consent] = await tx.select().from(documentConsentTable).where(eq(documentConsentTable.documentId, c.documentId!));
        const { tenants } = await scopeFiles(tx, c);
        if (!consent || consent.status !== "granted" || consentReviewDue(consent.validUntil) ||
          !tenants.some(t => t.documents.some(d => d.documentId === c.documentId)) ||
          tenants.some(t => t.documents.some(d => d.documentId === c.documentId) && !tenancyIsActive(t.moveOutDate))) {
          throw new BillingError("Withdrawal, expiry or inactive-tenancy reviews need a lawful hold or erasure decision.", 409);
        }
      }
    }
    const status = input.decision === "record_review_purpose" ? c.status : input.decision === "close_review" ? "completed" :
      input.decision === "hold" ? "hold" : input.decision === "approve_erasure" ? "processing" : "requested";
    const [updated] = await tx.update(tenantPrivacyRequestsTable).set({ status, reason: input.reason,
      ...(input.decision === "record_review_purpose" ? { reviewPurpose: input.reason, reason: c.reason } : {}),
      legalBasis: input.legalBasis ?? c.legalBasis, reviewedBy: actorId,
      releaseDecision: input.releaseDecision ?? c.releaseDecision,
      tenancyResolution: input.tenancyResolution ?? c.tenancyResolution,
      reviewAt: input.decision === "record_review_purpose" ? c.reviewAt : input.decision === "hold" ? new Date(input.reviewAt!) : null,
      ...(status === "completed" ? { completedAt: new Date(), tenantId: null, documentId: null, reason: null,
        legalBasis: null, releaseDecision: null, reviewPurpose: null, tenancyResolution: null, reviewedBy: null } : {}),
      processingAt: status === "processing" ? c.processingAt ?? new Date() : null,
    }).where(eq(tenantPrivacyRequestsTable.id, id)).returning();
    await appendRetentionAudit(tx, `tenant_privacy_${input.decision}`, actorId, c.id);
    return updated;
  });
  if (frozen.status === "completed" && frozen.scope === "tenant") {
    const intent = await readErasureIntent(frozen.id);
    if (intent) await completeTenantErasure(intent);
  }
  if (frozen.status !== "processing" || !frozen.processingAt || Date.now() - frozen.processingAt.getTime() < LINK_DRAIN_MS) return frozen;
  const erased = await db.transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(711110)`);
    await owner(tx, actorId);
    const [current] = await tx.select().from(tenantPrivacyRequestsTable).where(eq(tenantPrivacyRequestsTable.id, id)).for("update");
    if (current.status !== "processing") throw new BillingError("Erasure is no longer authorised.", 409);
    const { files, tenants } = await protectScope(tx, current);
    const intent: ErasureIntent = { version: 2, kind: current.scope === "tenant" ? "erase_tenant" : "erase_document",
      requestId: current.id, accountId: current.accountId!, authorisedAt: current.processingAt!.toISOString(),
      objectPaths: files.map(d => d.objectPath),
      documentBindings: files.map(d => ({ documentId: d.id, objectPath: d.objectPath,
        tenantIds: tenants.filter(t => t.documents.some(link => link.documentId === d.id)).map(t => t.id) })),
      ...(current.scope === "tenant" ? { tenantId: current.tenantId! } : {}) };
    try { await tenantPrivacyDependencies.recordIntent(intent); }
    catch { throw new BillingError("Approved independent recovery storage is unavailable. Erasure remains pending; contact support@mykiraydar.com.", 503); }
    await eraseScopedRecords(tx, intent, files.map(d => d.id));
    const [completed] = await tx.update(tenantPrivacyRequestsTable).set({ status: "completed", completedAt: new Date(),
      tenantId: null, documentId: null, reason: null, legalBasis: null, releaseDecision: null, reviewedBy: null, reviewAt: null,
      reviewPurpose: null, tenancyResolution: null,
    }).where(eq(tenantPrivacyRequestsTable.id, id)).returning();
    await appendRetentionAudit(tx, "tenant_privacy_erasure_completed", actorId, current.id);
    return { completed, intent };
  });
  // A write-ahead marker is not completion. Publish completion only after the
  // physical cleanup AND SQL transaction succeeded. A retry can finish a marker
  // write without rerunning an already completed tenant deletion.
  await completeTenantErasure(erased.intent);
  return erased.completed;
}
async function eraseScopedRecords(tx: Executor, intent: ErasureIntent, fileIds: string[]) {
  for (const path of intent.objectPaths) await tenantPrivacyDependencies.removeFile(path);
  if (intent.kind === "erase_tenant") {
    await tx.delete(managementRecordsTable).where(and(
      eq(managementRecordsTable.clientId, intent.accountId),
      eq(managementRecordsTable.tenantId, intent.tenantId!),
    ));
  }
  const all = await tx.select().from(tenantsTable).where(eq(tenantsTable.clientId, intent.accountId));
  for (const t of all) {
    if (intent.kind === "erase_tenant" && t.id === intent.tenantId) continue;
    const remaining = t.documents.filter(d => !d.documentId || !fileIds.includes(d.documentId));
    if (remaining.length !== t.documents.length) await tx.update(tenantsTable).set({ documents: remaining }).where(eq(tenantsTable.id, t.id));
  }
  if (fileIds.length) {
    await tx.delete(privateDocumentsTable).where(and(eq(privateDocumentsTable.clientId, intent.accountId), inArray(privateDocumentsTable.id, fileIds)));
    await tx.update(documentAccessAuditTable).set({ accountId: null }).where(inArray(documentAccessAuditTable.documentRef, fileIds));
  }
  if (intent.kind === "erase_tenant") await tx.delete(tenantsTable).where(and(eq(tenantsTable.id, intent.tenantId!), eq(tenantsTable.clientId, intent.accountId)));
}
export async function replayScopedErasure(intent: ErasureIntent) {
  if (intent.kind === "erase_account") throw new Error("Account intent needs account replay.");
  await db.transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(711110)`);
    const [request] = await tx.select().from(tenantPrivacyRequestsTable).where(eq(tenantPrivacyRequestsTable.id, intent.requestId)).for("update");
    if (request?.status === "hold") throw new Error("Restored hold blocks scoped replay.");
    if (request && ((request.accountId && request.accountId !== intent.accountId) ||
      (intent.kind === "erase_tenant" && request.tenantId && request.tenantId !== intent.tenantId))) throw new Error("Restored scoped authorisation binding mismatch.");
    if (request && (request.scope !== (intent.kind === "erase_tenant" ? "tenant" : "document") ||
        (request.documentId && intent.version === 2 && !intent.documentBindings!.some(binding => binding.documentId === request.documentId)))) {
      throw new Error("Restored review target differs from the immutable deletion scope.");
    }
    const [accountCase] = await tx.select().from(deletionRequestsTable).where(eq(deletionRequestsTable.accountId, intent.accountId));
    if (accountCase && ["hold", "processing", "financial_review"].includes(accountCase.status)) throw new Error("Restored account restriction blocks scoped replay.");
    const docs = await tx.select().from(privateDocumentsTable).where(eq(privateDocumentsTable.clientId, intent.accountId));
    const files = docs.filter(d => intent.objectPaths.includes(d.objectPath));
    await assertRestoredErasureScope(tx, intent);
    const protectedIds = new Set(intent.version === 2 ? intent.documentBindings!.map(binding => binding.documentId) : files.map(file => file.id));
    const protectedTenantIds = new Set(intent.version === 2 ? intent.documentBindings!.flatMap(binding => binding.tenantIds) : [intent.tenantId]);
    const holds = await tx.select().from(tenantPrivacyRequestsTable).where(and(eq(tenantPrivacyRequestsTable.accountId, intent.accountId), eq(tenantPrivacyRequestsTable.status, "hold")));
    if (holds.some(hold => (hold.documentId && protectedIds.has(hold.documentId)) ||
        (hold.tenantId && (hold.tenantId === intent.tenantId || protectedTenantIds.has(hold.tenantId))))) {
      throw new Error("A restored related legal hold blocks scoped replay.");
    }
    if (intent.kind === "erase_tenant") {
      const [tenant] = await tx.select().from(tenantsTable).where(and(eq(tenantsTable.id, intent.tenantId!), eq(tenantsTable.clientId, intent.accountId)));
      if (tenant) await protectScope(tx, { ...request, id: intent.requestId, accountId: intent.accountId, tenantId: intent.tenantId!, scope: "tenant" } as Case);
    } else {
      for (const doc of files) await protectScope(tx, { ...request, id: intent.requestId, accountId: intent.accountId, documentId: doc.id, scope: "document" } as Case);
    }
    await tenantPrivacyDependencies.recordIntent(intent);
    await eraseScopedRecords(tx, intent, [...protectedIds]);
    if (request) await tx.update(tenantPrivacyRequestsTable).set({ status: "completed", tenantId: null, documentId: null,
      completedAt: new Date(), reason: null, legalBasis: null, releaseDecision: null, reviewedBy: null, reviewAt: null }).where(eq(tenantPrivacyRequestsTable.id, intent.requestId));
    await appendRetentionAudit(tx, "tenant_privacy_recovery_replayed", "system", intent.requestId);
  });
  await completeTenantErasure(intent);
}
export async function scanDueReviews(after?: string, onlyAccountId?: string) {
  let queued = 0;
  // Account filter is for isolated synthetic fixtures, never accepted from HTTP.
  const docs = await db.select().from(privateDocumentsTable).where(and(after ? gt(privateDocumentsTable.id, after) : undefined,
    onlyAccountId ? eq(privateDocumentsTable.clientId, onlyAccountId) : undefined)).orderBy(privateDocumentsTable.id).limit(250);
  for (const doc of docs) {
    const [c] = await db.select().from(documentConsentTable).where(eq(documentConsentTable.documentId, doc.id));
    const tenants = await db.select().from(tenantsTable).where(eq(tenantsTable.clientId, doc.clientId));
    const linked = tenants.filter(t => t.documents.some(d => d.documentId === doc.id));
    // Discover promptly; the scheduler measures 30 days from confirmed move-out,
    // not from a review created another thirty days later.
    const closed = linked.length > 0 && linked.every(t => !tenancyIsActive(t.moveOutDate));
    if (c?.status === "granted" && !consentReviewDue(c.validUntil) && !closed && linked.length > 0) continue;
    await db.transaction(async tx => {
      await tx.execute(sql`select pg_advisory_xact_lock(711110)`);
      const [before] = await tx.select().from(tenantPrivacyRequestsTable).where(and(eq(tenantPrivacyRequestsTable.documentId, doc.id), ne(tenantPrivacyRequestsTable.status, "completed")));
      if (!before) { await requestInTransaction(tx, doc.clientId, "document", doc.id, closed ? "inactive_tenancy_review" : !linked.length ? "unlinked_document_review" : c ? "consent_or_expiry_review" : "legacy_consent_review"); queued++; }
    });
  }
  return { queued, nextCursor: docs.length === 250 ? docs.at(-1)!.id : null };
}
