import type { Response } from "express";
import { and, eq, sql } from "drizzle-orm";
import { db, deletionRequestsTable, managementRecordsTable, privateDocumentsTable, tenantsTable } from "@workspace/db";
import { BillingError } from "./billingError";
import { privateFileMetadata, privateFileStream } from "./privateStorage";
import { streamPrivateArchive } from "./privacyArchive";
import { tenantRecoveryState, visibleTenantRecords } from "./tenantRecoveryVisibility";
import { tenancyIsActive } from "./retentionPolicy";

export async function deletionTenantRoster(accountId: string) {
  const rows = await db.select().from(tenantsTable).where(eq(tenantsTable.clientId, accountId));
  const tenants = (await visibleTenantRecords(rows)).map(tenant => ({
    id: tenant.id, name: tenant.name, active: tenancyIsActive(tenant.moveOutDate), documentCount: tenant.documents.length,
  }));
  return { tenants, activeCount: tenants.filter(tenant => tenant.active).length };
}

/** Tenant-scoped files plus JSON records; no signed URLs or persistent archives. */
export async function streamPrivacyExport(accountId: string, tenantId: string | undefined, res: Response) {
  const [request] = await db.select().from(deletionRequestsTable).where(eq(deletionRequestsTable.accountId, accountId));
  if (!request || request.status !== "requested") throw new BillingError("Submit a deletion review request first. Export is unavailable while held or erasure is processing.");
  const rows = await db.select().from(tenantsTable).where(eq(tenantsTable.clientId, accountId));
  const tenants = await visibleTenantRecords(rows);
  const tenant = tenantId ? tenants.find(t => t.id === tenantId) : null;
  if (tenantId && !tenant) throw new BillingError("Tenant not found.", 404);
  const allRecords = await db.select().from(managementRecordsTable).where(eq(managementRecordsTable.clientId, accountId));
  const protectedIds = new Set<string>();
  // A financial/reference row can be restored without its tenant row. Consult
  // independent proof for those IDs too, rather than trusting the restored join.
  for (const id of new Set(allRecords.map(record => record.tenantId).filter((id): id is string => Boolean(id)))) {
    if (await tenantRecoveryState(id) !== "visible") protectedIds.add(id);
  }
  const records = allRecords.filter(record => !record.tenantId || !protectedIds.has(record.tenantId));
  const documents = tenant ? await db.select().from(privateDocumentsTable).where(eq(privateDocumentsTable.clientId, accountId)) : [];
  const referenced = new Set(tenant?.documents.map(d => d.documentId).filter(Boolean));
  const files = documents.filter(d => referenced.has(d.id));
  if (tenant?.documents.some(d => !d.documentId) || files.length !== referenced.size) {
    throw new BillingError("Some documents are device-only or missing. Securely hand over the originals or re-upload them before exporting; no partial document export was made.");
  }
  if (files.reduce((sum, f) => sum + f.size, 0) > 60 * 1024 * 1024) throw new BillingError("This tenant export exceeds 60 MB. Contact support for a secure handover.", 413);
  // Recheck just before serializing; file reads also recheck independently.
  for (const selected of tenant ? [tenant] : tenants) {
    if (await tenantRecoveryState(selected.id) !== "visible") throw new BillingError("Export scope changed during recovery review. Retry after authorised review.", 409);
  }
  const json = JSON.stringify({
    exportedAt: new Date().toISOString(), scope: tenant ? "single-tenant-handover" : "account-rental-records",
    tenants: tenant ? [tenant] : tenants,
    records: tenant ? records.filter(r => r.tenantId === tenant.id || (r.kind === "properties" && r.id === tenant.propertyId)) : records,
    documentFiles: files.map(f => ({ id: f.id, filename: `documents/${f.id}.${f.contentType === "application/pdf" ? "pdf" : f.contentType === "image/jpeg" ? "jpg" : f.contentType === "image/png" ? "png" : "webp"}`, contentType: f.contentType })),
    notice: "Sensitive private data. Share only with an authorised recipient through a secure channel. A completed download does not establish a lawful retention basis. Account-level exports contain records only; export each tenant separately for document bytes.",
  }, null, 2);
  if (Buffer.byteLength(json) > 5 * 1024 * 1024) throw new BillingError("Records exceed the export limit. Contact support.", 413);
  for (const file of files) {
    const metadata = await privateFileMetadata(file.objectPath);
    if (Number(metadata.size) !== file.size || metadata.contentType !== file.contentType) throw new BillingError("A document upload is incomplete or has changed. Resolve it before export.");
  }
  await streamPrivateArchive(json, files.map(file => {
      const ext = file.contentType === "application/pdf" ? "pdf" : file.contentType === "image/jpeg" ? "jpg" : file.contentType === "image/png" ? "png" : "webp";
      return { name: `documents/${file.id}.${ext}`, size: file.size, read: () => privateFileStream(file.objectPath) };
    }), res);
    await db.update(deletionRequestsTable).set({ events: sql`${deletionRequestsTable.events} || ${JSON.stringify([{ at: new Date().toISOString(), actorId: accountId, action: "export_delivered", note: tenantId ? `Tenant ${tenantId}` : "Account rental records" }])}::jsonb` })
      .where(and(eq(deletionRequestsTable.id, request.id), eq(deletionRequestsTable.status, "requested")));
}
