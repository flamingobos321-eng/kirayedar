import { and, eq, inArray, ne, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { db, documentConsentTable, documentAccessAuditTable, privateDocumentsTable, tenantPrivacyRequestsTable, tenantsTable, clientAccountsTable, deletionRequestsTable } from "@workspace/db";
import { digest } from "./recoveryPolicy";
import { BillingError } from "./billingError";
import { tenantRecoveryState } from "./tenantRecoveryVisibility";

export const CONSENT_NOTICE = "tenancy-purpose-alternatives-withdrawal-2026-10-28";
export function consentReviewDue(validUntil: string | null, today = new Date().toISOString().slice(0, 10)) {
  return Boolean(validUntil && validUntil < today);
}
export async function auditDocumentAccess(accountId: string, documentId: string, actorId: string, action: "signed_read" | "signed_upload" | "metadata" | "stream_export" | "owner_review") {
  const actorRef = digest(actorId), hour = new Date().toISOString().slice(0, 13);
  await db.insert(documentAccessAuditTable).values({ id: randomUUID(), accountId, documentRef: documentId, actorRef, action, hour })
    .onConflictDoUpdate({ target: [documentAccessAuditTable.documentRef, documentAccessAuditTable.actorRef, documentAccessAuditTable.action, documentAccessAuditTable.hour],
      set: { count: sql`least(${documentAccessAuditTable.count} + 1, 1000000)` } });
}
export async function assertDocumentOrdinaryAccess(path: string, action: "signed_read" | "signed_upload" | "metadata" | "stream_export") {
  const [doc] = await db.select().from(privateDocumentsTable).where(eq(privateDocumentsTable.objectPath, path));
  if (!doc) throw new BillingError("Document metadata is unavailable.", 404);
  const [account] = await db.select().from(clientAccountsTable).where(eq(clientAccountsTable.id, doc.clientId));
  const [accountCase] = await db.select().from(deletionRequestsTable).where(eq(deletionRequestsTable.accountId, doc.clientId));
  if (!account || (accountCase && ["hold", "processing", "financial_review"].includes(accountCase.status)) ||
      (account.subscriptionStatus !== "active" && accountCase?.status !== "requested") ||
      (action === "signed_upload" && accountCase)) throw new BillingError("Account document access is restricted for review.", 409);
  const [consent] = await db.select().from(documentConsentTable).where(eq(documentConsentTable.documentId, doc.id));
  if (!consent || consent.status !== "granted" || consentReviewDue(consent.validUntil)) {
    throw new BillingError("Document consent or expiry needs review. Open document privacy or contact support@mykiraydar.com.", 409);
  }
  const linked = await db.select().from(tenantsTable).where(eq(tenantsTable.clientId, doc.clientId));
  const tenantIds = linked.filter(t => t.documents.some(d => d.documentId === doc.id)).map(t => t.id);
  // Upload verification must work before a new file is attached to its tenant.
  // Only ordinary reads/exports require an existing visible tenant binding.
  if ((action === "signed_read" || action === "stream_export") && !tenantIds.length) {
    throw new BillingError("Unlinked private documents require authorised recovery review.", 409);
  }
  for (const tenantId of tenantIds) {
    if (await tenantRecoveryState(tenantId) !== "visible") {
      throw new BillingError("Tenant documents are protected by an independent erasure record.", 409);
    }
  }
  const cases = await db.select().from(tenantPrivacyRequestsTable).where(and(eq(tenantPrivacyRequestsTable.accountId, doc.clientId), ne(tenantPrivacyRequestsTable.status, "completed")));
  if (cases.some(c => ["hold", "processing"].includes(c.status) && (c.documentId === doc.id || (c.scope === "tenant" && c.tenantId && tenantIds.includes(c.tenantId))))) {
    throw new BillingError("Document access is restricted for privacy review.", 409);
  }
  await auditDocumentAccess(doc.clientId, doc.id, doc.clientId, action);
}

export async function assertTenantNotUnderReview(tenantId: string) {
  const cases = await db.select().from(tenantPrivacyRequestsTable).where(and(eq(tenantPrivacyRequestsTable.tenantId, tenantId), eq(tenantPrivacyRequestsTable.scope, "tenant"), ne(tenantPrivacyRequestsTable.status, "completed")));
  if (cases.length) throw new BillingError("Tenant deletion is under review. Records cannot be changed until it is resolved.", 409);
}
