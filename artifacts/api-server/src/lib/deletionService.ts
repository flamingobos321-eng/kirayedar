import { clerkClient } from "@clerk/express";
import { and, count, eq, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import {
  db, clientAccountsTable, deletionRequestsTable, privateDocumentsTable,
  billingAccountsTable, billingCheckoutsTable, billingReceiptsTable,
  tenantsTable,
  tenantPrivacyRequestsTable, documentAccessAuditTable,
} from "@workspace/db";
import { BillingError } from "./billingError";
import { deletePrivateFile } from "./privateStorage";
import { assertDeletionAllowed, LINK_DRAIN_MS } from "./deletionPolicy";
import { tenancyIsActive, validateReview, type ReviewDecision, type ReviewDetails } from "./retentionPolicy";
import { hasFinancialRecords } from "./financialRetentionConfig";
import { appendRetentionAudit, protectedPlatformFinancialInventory as financialInventory } from "./financialRetentionService";
import { recordErasureIntent } from "./recoveryLedger";

export async function createDeletionRequest(accountId: string, activeTenanciesAcknowledged = false) {
  return db.transaction(async tx => {
    // Serialize ownership-sensitive requests and account transitions.
    await tx.execute(sql`select pg_advisory_xact_lock(711110)`);
    const [account] = await tx.select().from(clientAccountsTable).where(eq(clientAccountsTable.id, accountId)).for("update");
    if (!account) throw new BillingError("Account not found.", 404);
    const tenancies = await tx.select().from(tenantsTable).where(eq(tenantsTable.clientId, accountId));
    if (tenancies.some(t => tenancyIsActive(t.moveOutDate)) && !activeTenanciesAcknowledged) {
      throw new BillingError("Active or unconfirmed tenancies exist. Review the warning and acknowledge their documents and rental records need a lawful resolution.");
    }
    const [owners] = await tx.select({ n: count() }).from(clientAccountsTable).where(eq(clientAccountsTable.role, "owner"));
    try { assertDeletionAllowed(account.role, owners.n); }
    catch (e) { throw new BillingError((e as Error).message); }
    await tx.insert(deletionRequestsTable).values({
      id: randomUUID(), accountId,
      tenancyResolution: activeTenanciesAcknowledged
        ? "Landlord confirmed permanent account closure after acknowledging loss of active tenancy records and the need to export them."
        : null,
    }).onConflictDoNothing();
    const [request] = await tx.select().from(deletionRequestsTable).where(eq(deletionRequestsTable.accountId, accountId));
    return request;
  });
}

// Explicit dependencies allow tests to exercise only synthetic accounts and fake providers.
export const deletionDependencies = {
  removeFile: deletePrivateFile,
  recordIntent: recordErasureIntent,
  removeIdentity: async (id: string) => {
    try { await clerkClient.users.deleteUser(id); }
    catch (error) {
      // Idempotent retry after identity deletion succeeded but DB completion failed.
      if (!(error && typeof error === "object" && "status" in error && error.status === 404)) throw error;
    }
  },
};

export async function processDeletion(id: string, decision: ReviewDecision, actorId: string, details: ReviewDetails) {
  // A session-independent request journal survives Clerk/storage failures.
  return db.transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(711110)`);
    const [request] = await tx.select().from(deletionRequestsTable).where(eq(deletionRequestsTable.id, id)).for("update");
    if (!request) throw new BillingError("Request not found.", 404);
    if (request.status === "completed") return request;
    if (!request.accountId) throw new BillingError("Request has no account binding.");
    const [actor] = await tx.select().from(clientAccountsTable).where(eq(clientAccountsTable.id, actorId));
    if (actor?.role !== "owner") throw new BillingError("Authorised app-owner administrator required.", 403);
    const [account] = await tx.select().from(clientAccountsTable).where(eq(clientAccountsTable.id, request.accountId)).for("update");
    if (!account) throw new BillingError("Account needs administrator recovery.");
    const [owners] = await tx.select({ n: count() }).from(clientAccountsTable).where(eq(clientAccountsTable.role, "owner"));
    try { assertDeletionAllowed(account.role, owners.n); }
    catch (e) { throw new BillingError((e as Error).message); }
    const tenancies = await tx.select().from(tenantsTable).where(eq(tenantsTable.clientId, account.id));
    const privacyHolds = await tx.select().from(tenantPrivacyRequestsTable).where(and(eq(tenantPrivacyRequestsTable.accountId, account.id), eq(tenantPrivacyRequestsTable.status, "hold")));
    if (decision === "no_retention_required" && privacyHolds.length) throw new BillingError("Tenant/document legal holds must be resolved before account erasure.", 409);
    try { validateReview(decision, details, request.status, tenancies.filter(t => tenancyIsActive(t.moveOutDate)).length); }
    catch (e) { throw new BillingError((e as Error).message); }
    const counts = await financialInventory(tx, account.id, request.id);
    if (decision === "no_retention_required" && hasFinancialRecords(counts)) {
      // Commit the blocked-action audit, but never delete or invent a retention
      // period. An owner-entered "no retention" note cannot bypass this gate.
      await appendRetentionAudit(tx, "financial_erasure_blocked", actorId, request.id, counts);
      return { financialBlocked: true as const };
    }
    const events = [...request.events, { at: new Date().toISOString(), actorId, action: decision,
      note: decision === "legal_hold" ? `${details.reason!.trim()}\nScope/minimum data: ${details.holdScope!.trim()}\nRelease criteria: ${details.holdReleaseCriteria!.trim()}` : details.reason!.trim() }];
    if (decision === "release_hold") {
      await appendRetentionAudit(tx, "legal_hold_released", actorId, request.id, counts);
      // Do not unpause product access or begin erasure. A new clearance is needed.
      const [released] = await tx.update(deletionRequestsTable).set({
        status: request.accessClosedAt ? "financial_review" : "requested", holdReason: null, holdScope: null, holdReleaseCriteria: null, holdAdminId: null, holdReviewAt: null,
        reviewedAt: new Date(), events,
      }).where(eq(deletionRequestsTable.id, id)).returning();
      return released;
    }
    if (decision === "legal_hold") {
      await appendRetentionAudit(tx, "legal_hold_applied", actorId, request.id, counts);
      if (request.status === "processing") throw new BillingError("Erasure has already started; resolve this request with the privacy administrator.");
      await tx.update(clientAccountsTable).set({ subscriptionStatus: "paused" }).where(eq(clientAccountsTable.id, account.id));
      const [held] = await tx.update(deletionRequestsTable).set({
        status: "hold", reviewedAt: new Date(), holdReason: details.reason!.trim(),
        holdScope: details.holdScope!.trim(), holdReleaseCriteria: details.holdReleaseCriteria!.trim(),
        holdAdminId: actorId, holdReviewAt: new Date(details.reviewAt!), events,
      }).where(eq(deletionRequestsTable.id, id)).returning();
      return held;
    }
    if (decision === "financial_review") {
      await tx.update(clientAccountsTable).set({ subscriptionStatus: "paused" }).where(eq(clientAccountsTable.id, account.id));
      await appendRetentionAudit(tx, "account_access_closed_for_financial_review", actorId, request.id, counts);
      const [restricted] = await tx.update(deletionRequestsTable).set({
        status: "financial_review", accessClosedAt: request.accessClosedAt ?? new Date(),
        processingAt: null, financialReviewAt: new Date(details.reviewAt!),
        financialReviewAdminId: actorId, financialReviewReason: details.reason!.trim(),
        reviewedAt: new Date(), events,
      }).where(eq(deletionRequestsTable.id, id)).returning();
      return restricted;
    }
    // Freeze first. Do not erase anything in this transaction: the freeze must commit
    // before outstanding signed PUT/GET URLs are allowed to expire.
    if (request.status !== "processing") {
      await appendRetentionAudit(tx, "reviewed_erasure_frozen", actorId, request.id, counts);
      await tx.update(clientAccountsTable).set({ subscriptionStatus: "paused" }).where(eq(clientAccountsTable.id, account.id));
      const [frozen] = await tx.update(deletionRequestsTable).set({ status: "processing", processingAt: new Date(), reviewedAt: new Date(),
        tenancyResolution: details.tenancyResolution?.trim() ?? null, events })
        .where(eq(deletionRequestsTable.id, id)).returning();
      return frozen;
    }
    return request;
  }).then(async request => {
    if ("financialBlocked" in request) throw new BillingError("Platform financial records require a specific retention review. Landlord notebook notes alone do not block deletion; no records were erased.");
    if (decision !== "no_retention_required" || request.status === "completed") return request;
    if (!request.processingAt || Date.now() - request.processingAt.getTime() < LINK_DRAIN_MS) return request;
    return executeFrozenDeletion(request.id);
  });
}

async function executeFrozenDeletion(id: string) {
  const [request] = await db.select().from(deletionRequestsTable).where(eq(deletionRequestsTable.id, id));
  if (!request?.accountId || request.status !== "processing") throw new BillingError("Request is not ready.");
  const accountId = request.accountId;
  // Retired billing cannot establish termination. Any stored external binding
  // or unfinished checkout below blocks erasure for manual review.
  return db.transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(711110)`);
    const [current] = await tx.select().from(deletionRequestsTable).where(eq(deletionRequestsTable.id, id)).for("update");
    if (current.status === "completed") return current;
    if (current.status !== "processing") throw new BillingError("Access is restricted for review; erasure is not authorised.");
    const [account] = await tx.select().from(clientAccountsTable).where(eq(clientAccountsTable.id, accountId)).for("update");
    if (!account) throw new BillingError("Account needs recovery.");
    const [owners] = await tx.select({ n: count() }).from(clientAccountsTable).where(eq(clientAccountsTable.role, "owner"));
    try { assertDeletionAllowed(account.role, owners.n); } catch (e) { throw new BillingError((e as Error).message); }
    const counts = await financialInventory(tx, accountId, current.id);
    const privacyHolds = await tx.select().from(tenantPrivacyRequestsTable).where(and(eq(tenantPrivacyRequestsTable.accountId, accountId), eq(tenantPrivacyRequestsTable.status, "hold")));
    if (privacyHolds.length) throw new BillingError("A tenant/document legal hold protects this account.", 409);
    if (hasFinancialRecords(counts)) {
      await appendRetentionAudit(tx, "financial_erasure_blocked_after_freeze", "system", current.id, counts);
      return { financialBlocked: true as const };
    }
    const [billing] = await tx.select().from(billingAccountsTable).where(eq(billingAccountsTable.accountId, accountId));
    if (billing?.membershipId) {
      throw new BillingError("An external billing binding requires manual reconciliation before erasure. Retired billing cannot verify termination.");
    }
    const checkouts = await tx.select().from(billingCheckoutsTable).where(and(eq(billingCheckoutsTable.accountId, accountId), eq(billingCheckoutsTable.completed, false)));
    if (checkouts.length) throw new BillingError("An unresolved checkout requires support review before erasure.");
    const documents = await tx.select().from(privateDocumentsTable).where(eq(privateDocumentsTable.clientId, accountId));
    // Durable outside the application DB/document restore set BEFORE any removal.
    // If persistence fails, transaction rollback retains all cleanup metadata.
    const boundTenants = await tx.select().from(tenantsTable).where(eq(tenantsTable.clientId, accountId));
    await deletionDependencies.recordIntent({
      version: 2, kind: "erase_account", requestId: current.id, accountId,
      authorisedAt: current.processingAt!.toISOString(),
      objectPaths: documents.map(document => document.objectPath),
      documentBindings: documents.map(document => ({ documentId: document.id, objectPath: document.objectPath,
        tenantIds: boundTenants.filter(tenant => tenant.documents.some(link => link.documentId === document.id)).map(tenant => tenant.id) })),
    });
    // Do not drop metadata on failure. Deleting a missing object is safe on retries.
    for (const document of documents) await deletionDependencies.removeFile(document.objectPath);
    // Last external action: preserve the identity binding until billing and files are safe.
    await deletionDependencies.removeIdentity(accountId);
    await tx.delete(billingReceiptsTable).where(eq(billingReceiptsTable.accountId, accountId));
    await tx.delete(billingCheckoutsTable).where(eq(billingCheckoutsTable.accountId, accountId));
    await tx.delete(billingAccountsTable).where(eq(billingAccountsTable.accountId, accountId));
    await tx.delete(clientAccountsTable).where(eq(clientAccountsTable.id, accountId));
    await tx.update(tenantPrivacyRequestsTable).set({ accountId: null, tenantId: null, documentId: null,
      status: "completed", completedAt: new Date(), reason: null, legalBasis: null, reviewPurpose: null,
      releaseDecision: null, tenancyResolution: null, reviewedBy: null, reviewAt: null }).where(eq(tenantPrivacyRequestsTable.accountId, accountId));
    await tx.update(documentAccessAuditTable).set({ accountId: null }).where(eq(documentAccessAuditTable.accountId, accountId));
    await appendRetentionAudit(tx, "reviewed_erasure_completed", "system", current.id, counts);
    // Completion audit is deliberately unlinked from email, user ID, tenant data and KYC.
    const [completed] = await tx.update(deletionRequestsTable).set({ status: "completed", accountId: null, completedAt: new Date(),
      holdReason: null, holdScope: null, holdReleaseCriteria: null, holdAdminId: null, holdReviewAt: null, tenancyResolution: null,
      financialReviewAdminId: null, financialReviewReason: null, financialReviewAt: null, events: [] }).where(eq(deletionRequestsTable.id, id)).returning();
    return completed;
  }).then(result => {
    if ("financialBlocked" in result) throw new BillingError("New platform financial records appeared after the freeze. Erasure stopped for a specific retention review.");
    return result;
  });
}
