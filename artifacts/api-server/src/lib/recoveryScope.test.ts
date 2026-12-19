import { after, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import express from "express";
import { gunzipSync } from "node:zlib";
import { extract } from "tar-stream";
import { eq, inArray } from "drizzle-orm";
import { db, pool, clientAccountsTable, tenantsTable, privateDocumentsTable,
  tenantPrivacyRequestsTable, deletionRequestsTable, managementRecordsTable,
  retentionAuditTable, documentAccessAuditTable } from "@workspace/db";
import { recordErasureIntent, completeTenantErasure, tenantIsErased } from "./recoveryLedger";
import { replayAccountErasure, verifyAccountErasure } from "./recoveryReplay";
import { assertDocumentOrdinaryAccess } from "./documentPrivacyGuard";
import { recordConsent } from "./tenantPrivacyService";
import { visibleTenantRecords } from "./tenantRecoveryVisibility";
import { deletionTenantRoster, streamPrivacyExport } from "./privacyExport";
import { apiErrorHandler } from "./httpSecurity";
import { withRecoveryStorage } from "./testing/recoveryStorageFixture";
import { erasureIntentSchema, type ErasureIntent } from "./recoveryPolicy";

after(async () => { await pool.end(); });
const evidence = { informed: true, necessary: true, alternativesExplained: true, method: "written_confirmation" };
const documentLink = (id: string) => ({ kind: "PAN card" as const, name: "synthetic-only.pdf", documentId: id });

test("scoped recovery rejects extra files, rebound IDs/paths/owners and related holds before deletion", async () => {
  assert.notEqual(process.env.NODE_ENV, "production");
  const accountId = `scope_fixture_${randomUUID()}`, foreignId = `scope_foreign_${randomUUID()}`;
  const tenantId = randomUUID(), otherTenantId = randomUUID(), documentId = randomUUID(), extraId = randomUUID();
  const requestId = randomUUID(), holdId = randomUUID(), expenseId = randomUUID();
  const path = `/synthetic-documents/private/kyc/${documentId}`, extraPath = `/synthetic-documents/private/kyc/${extraId}`;
  const changedPath = `/synthetic-documents/private/kyc/changed-${documentId}`;
  const intent: ErasureIntent = { version: 2, kind: "erase_tenant", requestId, accountId, tenantId,
    authorisedAt: new Date(0).toISOString(), objectPaths: [path],
    documentBindings: [{ documentId, objectPath: path, tenantIds: [tenantId] }] };
  try {
    await withRecoveryStorage(async fixture => {
      await db.insert(clientAccountsTable).values([accountId, foreignId].map(id => ({ id, email: `${id}@example.invalid`, name: "Synthetic scope fixture" })));
      const tenant = { id: tenantId, clientId: accountId, name: "Synthetic protected tenant", rent: 0, deposit: 0,
        moveOutDate: "2020-01-01", documents: [documentLink(documentId), documentLink(extraId)] };
      await db.insert(tenantsTable).values([tenant, { id: otherTenantId, clientId: foreignId, name: "Synthetic foreign tenant", rent: 0 }]);
      await db.insert(privateDocumentsTable).values([documentId, extraId].map(id => ({
        id, clientId: accountId, objectPath: id === documentId ? path : extraPath,
        name: "synthetic-only.pdf", contentType: "application/pdf", size: 1,
      })));
      await recordConsent(accountId, extraId, evidence, "PAN card");
      fixture.versions.set(path.slice(1), [1, 2]);
      fixture.versions.set(extraPath.slice(1), [1]);
      await recordErasureIntent(intent);
      await assert.rejects(replayAccountErasure(intent), /immutable deletion scope/);
      assert.deepEqual(fixture.versions.get(path.slice(1)), [1, 2]);
      assert.deepEqual(fixture.versions.get(extraPath.slice(1)), [1]);
      assert.equal(await tenantIsErased(tenantId), false);
      assert.equal((await visibleTenantRecords([tenant])).length, 0, "write-ahead protection must restrict ordinary visibility without pretending completion");
      await assert.rejects(assertDocumentOrdinaryAccess(extraPath, "signed_read"), /independent erasure/);
      await assert.rejects(verifyAccountErasure(intent), /remain/);

      await db.update(tenantsTable).set({ documents: [documentLink(documentId)] }).where(eq(tenantsTable.id, tenantId));
      await db.update(privateDocumentsTable).set({ objectPath: changedPath }).where(eq(privateDocumentsTable.id, documentId));
      await assert.rejects(replayAccountErasure(intent), /outside the immutable/);
      await db.update(privateDocumentsTable).set({ objectPath: path, clientId: foreignId }).where(eq(privateDocumentsTable.id, documentId));
      await assert.rejects(replayAccountErasure(intent), /ownership/);
      await db.update(privateDocumentsTable).set({ clientId: accountId }).where(eq(privateDocumentsTable.id, documentId));
      await db.update(tenantsTable).set({ documents: [documentLink(documentId)] }).where(eq(tenantsTable.id, otherTenantId));
      await assert.rejects(replayAccountErasure(intent), /tenant-document binding/);
      await db.update(tenantsTable).set({ documents: [] }).where(eq(tenantsTable.id, otherTenantId));

      await db.insert(tenantPrivacyRequestsTable).values({ id: holdId, accountId, scope: "tenant", tenantId,
        reasonCode: "synthetic_hold", status: "hold", reason: "Synthetic lawful hold", reviewedBy: accountId,
        reviewAt: new Date(Date.now() + 86400000) });
      await assert.rejects(replayAccountErasure(intent), /hold/);
      await db.update(tenantPrivacyRequestsTable).set({ status: "requested", releaseDecision: "Synthetic documented release" }).where(eq(tenantPrivacyRequestsTable.id, holdId));
      await db.insert(managementRecordsTable).values({ id: expenseId, clientId: accountId, kind: "expense", tenantId, amount: 1 });
      // An expense note is notebook data, not a platform financial-retention hold.
      await replayAccountErasure(intent);
      await verifyAccountErasure(intent);
      await replayAccountErasure(intent); // Idempotent after SQL and completion.
      assert.equal(await tenantIsErased(tenantId), true);
      assert.equal((await db.select().from(tenantsTable).where(eq(tenantsTable.id, tenantId))).length, 0);
      assert.equal((await db.select().from(managementRecordsTable).where(eq(managementRecordsTable.id, expenseId))).length, 0);
      assert.equal((await db.select().from(privateDocumentsTable).where(eq(privateDocumentsTable.id, extraId))).length, 1);
      assert.deepEqual(fixture.versions.get(extraPath.slice(1)), [1], "never erase a file outside the approved scope");
      await assert.rejects(assertDocumentOrdinaryAccess(extraPath, "signed_read"), /Unlinked/);
      await assertDocumentOrdinaryAccess(extraPath, "metadata");
      await assertDocumentOrdinaryAccess(extraPath, "signed_upload"); // New-upload verification still works before attachment.

      // An absent tenant and absent original path are not sufficient proof:
      // restore an authorised document ID under a DIFFERENT path/owner.
      await db.insert(privateDocumentsTable).values({ id: documentId, clientId: foreignId,
        objectPath: changedPath, name: "synthetic-only.pdf", contentType: "application/pdf", size: 1 });
      await assert.rejects(verifyAccountErasure(intent), /metadata.*references remain/);
      await db.delete(privateDocumentsTable).where(eq(privateDocumentsTable.id, documentId));
      // A dangling restored reference is also detected even with no file row.
      await db.update(tenantsTable).set({ documents: [documentLink(documentId)] }).where(eq(tenantsTable.id, otherTenantId));
      await assert.rejects(verifyAccountErasure(intent), /references remain/);
      await db.update(tenantsTable).set({ documents: [] }).where(eq(tenantsTable.id, otherTenantId));

      await db.insert(tenantsTable).values({ ...tenant, documents: [documentLink(documentId)] });
      const legacy: ErasureIntent = { version: 1, kind: "erase_tenant", requestId: randomUUID(), accountId,
        tenantId, authorisedAt: new Date(0).toISOString(), objectPaths: [path] };
      await assert.rejects(replayAccountErasure(legacy), /Legacy scoped intent/);
      await db.delete(retentionAuditTable).where(eq(retentionAuditTable.requestId, legacy.requestId));
      assert.equal(erasureIntentSchema.safeParse({ ...intent, documentBindings: undefined }).success, false);
      await assert.rejects(recordErasureIntent({ ...intent, requestId: randomUUID(), objectPaths: [], documentBindings: undefined }), /Version 2 requires/);
      assert.equal(erasureIntentSchema.safeParse({ ...intent,
        documentBindings: [{ documentId, objectPath: path, tenantIds: [otherTenantId] }] }).success, false);
      const events = await db.select().from(retentionAuditTable).where(eq(retentionAuditTable.requestId, requestId));
      assert.ok(events.some(event => event.action === "recovery_erasure_blocked"));
      assert.ok(events.some(event => event.action === "tenant_privacy_recovery_replayed"));
      assert.ok(!JSON.stringify(events).includes("synthetic-only.pdf"));
    });
  } finally {
    await db.delete(tenantPrivacyRequestsTable).where(eq(tenantPrivacyRequestsTable.id, holdId));
    await db.delete(documentAccessAuditTable).where(inArray(documentAccessAuditTable.documentRef, [documentId, extraId]));
    await db.delete(clientAccountsTable).where(inArray(clientAccountsTable.id, [accountId, foreignId]));
    await db.delete(retentionAuditTable).where(inArray(retentionAuditTable.requestId, [requestId, holdId, documentId, extraId]));
  }
});

test("restored tenants are absent from deletion rosters, account archives and tenant handovers", async () => {
  assert.notEqual(process.env.NODE_ENV, "production");
  const accountId = `export_fixture_${randomUUID()}`, foreignId = `export_foreign_${randomUUID()}`;
  const erasedId = randomUUID(), visibleId = randomUUID(), extraDocumentId = randomUUID();
  const intentId = randomUUID(), deletionId = randomUUID(), foreignDeletionId = randomUUID();
  const hiddenExpenseId = randomUUID(), visibleExpenseId = randomUUID();
  const path = `/synthetic-documents/private/kyc/${extraDocumentId}`;
  let server: ReturnType<ReturnType<typeof express>["listen"]> | undefined;
  try {
    await withRecoveryStorage(async () => {
      await db.insert(clientAccountsTable).values([accountId, foreignId].map(id => ({ id, email: `${id}@example.invalid`, name: "Synthetic export fixture" })));
      const intent: ErasureIntent = { version: 2, kind: "erase_tenant", requestId: intentId, accountId, tenantId: erasedId,
        authorisedAt: new Date(0).toISOString(), objectPaths: [], documentBindings: [] };
      await recordErasureIntent(intent);
      await completeTenantErasure(intent); // Simulate proof retained outside restore.
      await db.insert(tenantsTable).values([
        { id: erasedId, clientId: accountId, name: "Never export restored private name", rent: 0, documents: [documentLink(extraDocumentId)] },
        { id: visibleId, clientId: accountId, name: "Synthetic visible tenant", rent: 0 },
      ]);
      await db.insert(privateDocumentsTable).values({ id: extraDocumentId, clientId: accountId, objectPath: path,
        name: "synthetic-only.pdf", contentType: "application/pdf", size: 1 });
      await recordConsent(accountId, extraDocumentId, evidence, "PAN card");
      await assert.rejects(assertDocumentOrdinaryAccess(path, "signed_read"), /independent erasure/);
      await db.insert(deletionRequestsTable).values([
        { id: deletionId, accountId, status: "requested" }, { id: foreignDeletionId, accountId: foreignId, status: "requested" },
      ]);
      await db.insert(managementRecordsTable).values([
        { id: hiddenExpenseId, clientId: accountId, kind: "expense", tenantId: erasedId, amount: 0 },
        { id: visibleExpenseId, clientId: accountId, kind: "expense", tenantId: visibleId, amount: 0 },
      ]);
      const roster = await deletionTenantRoster(accountId);
      assert.deepEqual(roster.tenants.map(tenant => tenant.id), [visibleId]);
      assert.equal(roster.activeCount, 1);
      const app = express();
      app.get("/export", async (req, res) => { await streamPrivacyExport(
        req.query.foreign ? foreignId : accountId, typeof req.query.tenantId === "string" ? req.query.tenantId : undefined, res); });
      app.use(apiErrorHandler);
      server = app.listen(0, "127.0.0.1");
      await new Promise<void>(resolve => server!.once("listening", resolve));
      const address = server.address();
      assert.ok(address && typeof address === "object");
      const base = `http://127.0.0.1:${address.port}/export`;
      for (const query of [`?tenantId=${erasedId}`, `?foreign=1&tenantId=${visibleId}`]) {
        const response = await fetch(base + query);
        assert.equal(response.status, 404);
        assert.ok(!(await response.text()).includes("Never export"));
      }
      const response = await fetch(base);
      assert.equal(response.status, 200);
      assert.match(response.headers.get("cache-control") ?? "", /no-store/);
      const archive = extract(), entries = new Map<string, Buffer>();
      archive.on("entry", (header, stream, next) => {
        const chunks: Buffer[] = [];
        stream.on("data", chunk => { assert.ok(Buffer.isBuffer(chunk)); chunks.push(chunk); });
        stream.on("end", () => { entries.set(header.name, Buffer.concat(chunks)); next(); });
        stream.resume();
      });
      const done = new Promise<void>((resolve, reject) => { archive.on("finish", resolve); archive.on("error", reject); });
      archive.end(gunzipSync(Buffer.from(await response.arrayBuffer())));
      await done;
      const text = entries.get("records.json")!.toString();
      const payload = JSON.parse(text);
      assert.deepEqual(payload.tenants.map((tenant: { id: string }) => tenant.id), [visibleId]);
      assert.deepEqual(payload.records.map((record: { id: string }) => record.id), [visibleExpenseId]);
      assert.ok(!text.includes(erasedId) && !text.includes("Never export") && !text.includes(extraDocumentId));
      // A reference can survive without its tenant row; it must remain hidden.
      await db.delete(tenantsTable).where(eq(tenantsTable.id, erasedId));
      assert.deepEqual((await deletionTenantRoster(accountId)).tenants.map(tenant => tenant.id), [visibleId]);
      assert.equal((await fetch(base + `?tenantId=${erasedId}`)).status, 404);
      const [orphan] = await db.select().from(managementRecordsTable).where(eq(managementRecordsTable.id, hiddenExpenseId));
      assert.equal(orphan.tenantId, erasedId, "fixture exercises a surviving reference, not a cascaded deletion");
      const orphanResponse = await fetch(base);
      assert.equal(orphanResponse.status, 200);
      const orphanArchive = gunzipSync(Buffer.from(await orphanResponse.arrayBuffer()));
      assert.ok(!orphanArchive.includes(Buffer.from(erasedId)) && !orphanArchive.includes(Buffer.from(hiddenExpenseId)));
    });
  } finally {
    if (server) await new Promise<void>(resolve => server!.close(() => resolve()));
    await db.delete(documentAccessAuditTable).where(eq(documentAccessAuditTable.documentRef, extraDocumentId));
    await db.delete(deletionRequestsTable).where(inArray(deletionRequestsTable.id, [deletionId, foreignDeletionId]));
    await db.delete(clientAccountsTable).where(inArray(clientAccountsTable.id, [accountId, foreignId]));
    await db.delete(retentionAuditTable).where(inArray(retentionAuditTable.requestId, [intentId, extraDocumentId]));
  }
});
