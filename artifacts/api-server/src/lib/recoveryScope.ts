import { eq, inArray, or, sql } from "drizzle-orm";
import { db, privateDocumentsTable, tenantsTable } from "@workspace/db";
import { canonicalErasureIntent, type ErasureIntent } from "./recoveryPolicy";

type Reader = Pick<typeof db, "select">;

async function scopeRows(reader: Reader, intent: ErasureIntent) {
  const ids = intent.version === 2 ? intent.documentBindings!.map(binding => binding.documentId) : [];
  const documents = intent.objectPaths.length || ids.length
    ? await reader.select().from(privateDocumentsTable).where(or(
      inArray(privateDocumentsTable.id, ids), inArray(privateDocumentsTable.objectPath, intent.objectPaths),
    )) : [];
  // Check cross-account links too: a restored row must not change the ownership
  // or expand the subjects affected by an immutable erasure authorization.
  const tenants = ids.length || intent.tenantId
    ? await reader.select().from(tenantsTable).where(or(
      intent.tenantId ? eq(tenantsTable.id, intent.tenantId) : undefined,
      ids.length ? sql`exists (
        select 1 from jsonb_array_elements(${tenantsTable.documents}) as recovery_doc
        where ${inArray(sql`recovery_doc->>'documentId'`, ids)}
      )` : undefined,
    )) : [];
  return { ids: new Set(ids), documents, tenants };
}

/** Must run under the recovery/write advisory lock BEFORE external deletion. */
export async function assertRestoredErasureScope(reader: Reader, input: ErasureIntent) {
  const intent = canonicalErasureIntent(input);
  const { ids, documents, tenants } = await scopeRows(reader, intent);
  if (intent.version === 1) {
    if (intent.kind !== "erase_account" &&
        (intent.kind === "erase_document" || tenants.some(t => t.id === intent.tenantId) || documents.length)) {
      throw new Error("Legacy scoped intent lacks immutable document/tenant bindings; manual recovery review required.");
    }
    return;
  }
  const bindings = intent.documentBindings!;
  if (documents.some(document => document.clientId !== intent.accountId ||
      !bindings.some(binding => binding.documentId === document.id && binding.objectPath === document.objectPath))) {
    throw new Error("Restored document ID, ownership or path is outside the immutable deletion scope; manual review required.");
  }
  for (const binding of bindings) {
    const linked = tenants.filter(t => t.documents.some(document => document.documentId === binding.documentId));
    if (linked.some(t => t.clientId !== intent.accountId || !binding.tenantIds.includes(t.id))) {
      throw new Error("Restored tenant-document binding is outside the immutable deletion scope; manual review required.");
    }
  }
  if (intent.kind === "erase_tenant") {
    const tenant = tenants.find(t => t.id === intent.tenantId);
    if (tenant) {
      const linked = tenant.documents.map(document => document.documentId);
      if (tenant.clientId !== intent.accountId || linked.some(id => !id || !ids.has(id)) ||
          new Set(linked).size !== linked.length || linked.length !== ids.size ||
          bindings.some(binding => binding.tenantIds.length !== 1 || binding.tenantIds[0] !== tenant.id)) {
        throw new Error("Restored tenant documents differ from the complete immutable deletion scope; manual review required.");
      }
    }
  }
}

/** Never certify completion from just an absent tenant or the original paths. */
export async function assertNoRestoredErasureBindings(reader: Reader, input: ErasureIntent) {
  const intent = canonicalErasureIntent(input);
  const { ids, documents, tenants } = await scopeRows(reader, intent);
  if (documents.length || tenants.some(t =>
    (intent.kind === "erase_tenant" && t.id === intent.tenantId) ||
    t.documents.some(document => document.documentId && ids.has(document.documentId)))) {
    throw new Error("Restored erased document metadata or tenant-document references remain; keep recovery locked.");
  }
  if (intent.version === 1 && intent.kind === "erase_document") {
    throw new Error("Legacy document intent cannot prove its original tenant bindings; manual recovery review required.");
  }
}
