import { eq } from "drizzle-orm";
import { db, clientAccountsTable, deletionRequestsTable, tenantPrivacyRequestsTable, tenantsTable } from "@workspace/db";
import configuration from "../config/notebook-deletion.json";
import { processDeletion } from "./deletionService";
import { deletionStage, deletionDueAt } from "./deletionSchedule";
import { assertRecoveryWorkAllowed } from "./recoveryAccess";
import { requestTenantErasure, reviewPrivacyCase, scanDueReviews } from "./tenantPrivacyService";
import { tenancyIsActive } from "./retentionPolicy";

export const scheduledDeletionDependencies = {
  enabled: () => configuration.automaticDeletionEnabled,
  recoveryCheck: assertRecoveryWorkAllowed,
  processAccount: processDeletion,
  processScope: reviewPrivacyCase,
};

/**
 * Default is read-only. Execution requires activation AND recovery availability.
 * Holds/financial reviews never become eligible just because a deadline passed.
 * Retries use the existing write-ahead journal, signed-link drain and eraser.
 */
export async function runDueAccountDeletions(
  actorId: string, execute = false, now = Date.now(), dependencies = scheduledDeletionDependencies,
) {
  const [actor] = await db.select().from(clientAccountsTable).where(eq(clientAccountsTable.id, actorId));
  if (actor?.role !== "owner") throw new Error("App-owner administrator required.");
  if (configuration.eligibleRecordWindowDays !== 30) throw new Error("Unapproved deletion window.");
  if (execute) {
    if (!dependencies.enabled()) throw new Error("Automatic deletion is disabled. No records were changed.");
    await dependencies.recoveryCheck();
  }
  const requests = await db.select().from(deletionRequestsTable);
  const outcomes: { requestId: string; stage: string; dueAt: string; result: string }[] = [];
  for (const request of requests) {
    if (request.status === "completed") continue;
    const dueAt = deletionDueAt(request.createdAt).toISOString();
    const stage = deletionStage(request, now);
    if (!execute || !["prepare", "erase"].includes(stage)) {
      outcomes.push({ requestId: request.id, stage, dueAt, result: execute ? "unchanged" : "dry_run" });
      continue;
    }
    // Isolate failures: one blocked account must not stop other eligible jobs.
    try {
      const result = await dependencies.processAccount(request.id, "no_retention_required", actorId, {
        reason: "Owner-requested 30-day deletion workflow for eligible closed notebook records.",
        tenancyResolution: request.tenancyResolution ?? undefined,
      });
      outcomes.push({ requestId: request.id, stage, dueAt, result: result.status });
    } catch {
      // Avoid customer/provider data in worker reports. The detailed existing
      // audit remains owner-only; failures are pending, never completed.
      outcomes.push({ requestId: request.id, stage, dueAt, result: "blocked_or_retry_required" });
    }
  }
  return { automaticDeletionEnabled: dependencies.enabled(), executed: execute, outcomes };
}

/** Separate scopes reuse the same authorised, idempotent document/tenant eraser. */
export async function runDueScopedDeletions(
  actorId: string, execute = false, now = Date.now(), dependencies = scheduledDeletionDependencies,
) {
  const [actor] = await db.select().from(clientAccountsTable).where(eq(clientAccountsTable.id, actorId));
  if (actor?.role !== "owner") throw new Error("App-owner administrator required.");
  if (configuration.eligibleRecordWindowDays !== 30) throw new Error("Unapproved deletion window.");
  if (execute) {
    if (!dependencies.enabled()) throw new Error("Automatic deletion is disabled. No records were changed.");
    await dependencies.recoveryCheck();
  }
  const tenants = await db.select().from(tenantsTable);
  let discoveryBlocked = 0;
  // Discover confirmed move-outs, including tenants with no document uploads.
  // Dry run must not even create a request.
  if (execute) {
    for (const tenant of tenants.filter(t => !tenancyIsActive(t.moveOutDate))) {
      try { await requestTenantErasure(tenant.clientId, tenant.id); }
      catch { discoveryBlocked++; }
    }
    let cursor: string | undefined;
    do {
      const page = await scanDueReviews(cursor);
      cursor = page.nextCursor ?? undefined;
    } while (cursor);
  }
  const cases = await db.select().from(tenantPrivacyRequestsTable);
  const outcomes: { requestId: string; stage: string; dueAt: string; result: string }[] = [];
  for (const entry of cases.filter(c => c.status !== "completed")) {
    const linked = entry.scope === "tenant" ? tenants.filter(t => t.id === entry.tenantId) :
      tenants.filter(t => t.documents.some(d => d.documentId === entry.documentId));
    const closed = linked.length > 0 && linked.every(t => !tenancyIsActive(t.moveOutDate));
    // Never start a second 30-day timer when discovering an older move-out.
    const closure = closed ? new Date(Math.min(entry.requestedAt.getTime(),
      Math.max(...linked.map(t => Date.parse(`${t.moveOutDate}T00:00:00Z`))))) : entry.requestedAt;
    const dueAt = deletionDueAt(closure).toISOString();
    const stage = deletionStage({ ...entry, createdAt: closure }, now);
    const explicitDeletionScope = ["tenant_deletion", "consent_withdrawal", "inactive_tenancy_review", "unlinked_document_review"].includes(entry.reasonCode);
    const needsClosure = entry.scope === "tenant" || entry.reasonCode === "inactive_tenancy_review";
    if (!execute || !explicitDeletionScope || !["prepare", "erase"].includes(stage) || (needsClosure && !closed && !entry.tenancyResolution)) {
      outcomes.push({ requestId: entry.id, stage, dueAt, result: execute ? "unchanged" : "dry_run" });
      continue;
    }
    try {
      const result = await dependencies.processScope(entry.id, actorId, {
        decision: "approve_erasure",
        reason: "Owner-requested 30-day cleanup of eligible closed notebook records.",
        legalBasis: "Deletion request or confirmed closure under the notebook privacy policy; specific exceptions remain protected.",
        tenancyResolution: entry.tenancyResolution ?? undefined,
      });
      outcomes.push({ requestId: entry.id, stage, dueAt, result: result.status });
    } catch {
      outcomes.push({ requestId: entry.id, stage, dueAt, result: "blocked_or_retry_required" });
    }
  }
  return { automaticDeletionEnabled: dependencies.enabled(), executed: execute, discoveryBlocked, outcomes };
}
