import { and, eq, sql } from "drizzle-orm";
import { db, clientAccountsTable, deletionRequestsTable, privateDocumentsTable, billingAccountsTable, billingCheckoutsTable, billingReceiptsTable, tenantPrivacyRequestsTable, documentAccessAuditTable } from "@workspace/db";
import { deletionDependencies } from "./deletionService";
import { deletePrivateFile, privateDeletionResidue } from "./privateStorage";
import { recordErasureIntent, verifyIntentProtection, tenantIsErased } from "./recoveryLedger";
import { protectedPlatformFinancialInventory as financialInventory, appendRetentionAudit } from "./financialRetentionService";
import { hasFinancialRecords } from "./financialRetentionConfig";
import type { ErasureIntent } from "./recoveryPolicy";
import { replayScopedErasure } from "./tenantPrivacyService";
import { assertRestoredErasureScope, assertNoRestoredErasureBindings } from "./recoveryScope";

export const recoveryReplayDependencies = {
  recordIntent: recordErasureIntent,
  reconcile: async (id: string) => {
    const [billing] = await db.select().from(billingAccountsTable).where(eq(billingAccountsTable.accountId, id));
    if (billing?.membershipId) throw new Error("Manual provider termination review required before recovery erasure.");
  },
  removeFile: deletePrivateFile,
  removeIdentity: (id: string) => deletionDependencies.removeIdentity(id),
  residue: privateDeletionResidue,
  verifyProtection: verifyIntentProtection,
};

export async function replayAccountErasure(intent: ErasureIntent) {
  try {
    await replayErasure(intent);
  } catch (error) {
    // Separate from the rolled-back cleanup transaction; never log document
    // names, paths or the raw exception in the retention trail.
    await appendRetentionAudit(db, "recovery_erasure_blocked", "system", intent.requestId);
    throw error;
  }
}

async function replayErasure(intent: ErasureIntent) {
  if (intent.kind !== "erase_account") return replayScopedErasure(intent);
  // An old snapshot may contain a hold/financial obligation. Never silently
  // reinterpret it as permission to erase; keep recovery locked for review.
  const [before] = await db.select().from(deletionRequestsTable).where(eq(deletionRequestsTable.accountId, intent.accountId));
  if (before && (before.id !== intent.requestId || ["hold", "financial_review"].includes(before.status))) {
    throw new Error("Restored review/hold needs explicit authorised resolution before replay.");
  }
  const [exists] = await db.select().from(clientAccountsTable).where(eq(clientAccountsTable.id, intent.accountId));
  if (exists) await recoveryReplayDependencies.reconcile(intent.accountId);
  await db.transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(711110)`);
    const [account] = await tx.select().from(clientAccountsTable).where(eq(clientAccountsTable.id, intent.accountId)).for("update");
    const cases = await tx.select().from(deletionRequestsTable).where(eq(deletionRequestsTable.accountId, intent.accountId)).for("update");
    const [boundCase] = await tx.select().from(deletionRequestsTable).where(eq(deletionRequestsTable.id, intent.requestId)).for("update");
    if (boundCase?.accountId && boundCase.accountId !== intent.accountId) throw new Error("Restored authorisation binding mismatch.");
    if (cases.some(c => c.id !== intent.requestId || ["hold", "financial_review"].includes(c.status))) throw new Error("Protected review blocks replay.");
    if (account?.role === "owner") throw new Error("Restored owner account requires manual recovery review.");
    const privacyHolds = await tx.select().from(tenantPrivacyRequestsTable).where(and(eq(tenantPrivacyRequestsTable.accountId, intent.accountId), eq(tenantPrivacyRequestsTable.status, "hold")));
    if (privacyHolds.length) throw new Error("Restored tenant/document hold blocks account replay.");
    const counts = await financialInventory(tx, intent.accountId, intent.requestId);
    if (hasFinancialRecords(counts)) throw new Error("Restored financial records require adviser-approved handling; replay remains locked.");
    const [billing] = await tx.select().from(billingAccountsTable).where(eq(billingAccountsTable.accountId, intent.accountId));
    if (billing?.membershipId) {
      throw new Error("Manual provider termination review required before recovery erasure.");
    }
    const pending = await tx.select().from(billingCheckoutsTable).where(and(eq(billingCheckoutsTable.accountId, intent.accountId), eq(billingCheckoutsTable.completed, false)));
    if (pending.length) throw new Error("Restored unresolved checkout blocks replay.");
    const files = await tx.select().from(privateDocumentsTable).where(eq(privateDocumentsTable.clientId, intent.accountId));
    if (files.some(f => !intent.objectPaths.includes(f.objectPath))) throw new Error("Restored document is outside the authorised intent; review required.");
    await assertRestoredErasureScope(tx, intent);
    await recoveryReplayDependencies.recordIntent(intent);
    for (const path of intent.objectPaths) await recoveryReplayDependencies.removeFile(path);
    await recoveryReplayDependencies.removeIdentity(intent.accountId);
    // Same ordered cleanup as reviewed live erasure. These billing references
    // do not cascade. Financial/provider/checkout gates above must pass first.
    await tx.delete(billingReceiptsTable).where(eq(billingReceiptsTable.accountId, intent.accountId));
    await tx.delete(billingCheckoutsTable).where(eq(billingCheckoutsTable.accountId, intent.accountId));
    await tx.delete(billingAccountsTable).where(eq(billingAccountsTable.accountId, intent.accountId));
    await tx.delete(clientAccountsTable).where(eq(clientAccountsTable.id, intent.accountId));
    await tx.update(tenantPrivacyRequestsTable).set({ accountId: null, tenantId: null, documentId: null,
      status: "completed", completedAt: new Date(), reason: null, legalBasis: null, reviewPurpose: null,
      releaseDecision: null, tenancyResolution: null, reviewedBy: null, reviewAt: null }).where(eq(tenantPrivacyRequestsTable.accountId, intent.accountId));
    await tx.update(documentAccessAuditTable).set({ accountId: null }).where(eq(documentAccessAuditTable.accountId, intent.accountId));
    await tx.insert(deletionRequestsTable).values({
      id: intent.requestId, accountId: null, status: "completed", completedAt: new Date(),
    }).onConflictDoUpdate({ target: deletionRequestsTable.id, set: {
      accountId: null, status: "completed", completedAt: new Date(), events: [],
      holdReason: null, holdScope: null, holdReleaseCriteria: null, holdAdminId: null, holdReviewAt: null,
      financialReviewReason: null, financialReviewAdminId: null, financialReviewAt: null, tenancyResolution: null,
    } });
    await appendRetentionAudit(tx, "recovery_erasure_replayed", "system", intent.requestId, counts);
  });
}

export async function verifyAccountErasure(intent: ErasureIntent) {
  await assertNoRestoredErasureBindings(db, intent);
  const accounts = await db.select({ id: clientAccountsTable.id }).from(clientAccountsTable).where(eq(clientAccountsTable.id, intent.accountId));
  const docs = await db.select({ id: privateDocumentsTable.id, objectPath: privateDocumentsTable.objectPath }).from(privateDocumentsTable).where(eq(privateDocumentsTable.clientId, intent.accountId));
  if (intent.kind === "erase_account" && (accounts.length || docs.length)) throw new Error("Restored account/document metadata remains.");
  if (intent.kind !== "erase_account" && docs.some(d => intent.objectPaths.includes(d.objectPath))) throw new Error("Restored erased document metadata remains.");
  if (intent.kind === "erase_tenant") {
    const { tenantsTable } = await import("@workspace/db");
    const remaining = await db.select({ id: tenantsTable.id }).from(tenantsTable).where(eq(tenantsTable.id, intent.tenantId!));
    if (remaining.length) throw new Error("Restored erased tenant remains.");
    if (!(await tenantIsErased(intent.tenantId!))) throw new Error("Tenant completion proof missing.");
  }
  await recoveryReplayDependencies.verifyProtection(intent);
  for (const path of intent.objectPaths) {
    const residue = await recoveryReplayDependencies.residue(path);
    if (residue.liveGenerations || residue.softDeleted !== 0) throw new Error("Storage expiry is incomplete or unverified; keep recovery locked.");
  }
}
