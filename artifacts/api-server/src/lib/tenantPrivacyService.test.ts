import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { db, pool, clientAccountsTable, tenantsTable, privateDocumentsTable, documentConsentTable,
  tenantPrivacyRequestsTable, documentAccessAuditTable, retentionAuditTable } from "@workspace/db";
import { UploadTenantDocumentBody } from "@workspace/api-zod";
import { recordConsent, withdrawConsent, requestTenantErasure, reviewPrivacyCase, tenantPrivacyDependencies, scanDueReviews, privacyDocuments, listPrivacyCaseDtos } from "./tenantPrivacyService";
import { BillingError } from "./billingError";
import { assertDocumentOrdinaryAccess } from "./documentPrivacyGuard";
import { privateFileMetadata } from "./privateStorage";
import { readErasureIntents, assertAccountNotErased, tenantIsErased, tenantHasErasureIntent } from "./recoveryLedger";
import { replayAccountErasure, verifyAccountErasure } from "./recoveryReplay";
import { withRecoveryStorage } from "./testing/recoveryStorageFixture";

test("synthetic consent, expiry, restricted review, holds, scoped deletion and restored-file replay", async () => {
  assert.notEqual(process.env.NODE_ENV, "production");
  const accountId = `doc_privacy_test_${randomUUID()}`, ownerId = `doc_privacy_owner_${randomUUID()}`, foreignId = `doc_privacy_foreign_${randomUUID()}`;
  const documentId = randomUUID(), retryDocumentId = randomUUID(), tenantId = randomUUID();
  const accountIds = [accountId, ownerId, foreignId], caseIds: string[] = [];
  const original = { ...tenantPrivacyDependencies };
  const evidence = { informed: true, necessary: true, alternativesExplained: true, method: "written_confirmation", validUntil: "2099-01-01" };
  const basis = "Synthetic fixture: reviewed purpose and no remaining document obligation.";
  try {
    await withRecoveryStorage(async f => {
      const path = `/synthetic-documents/private/kyc/${documentId}`;
      await db.insert(clientAccountsTable).values(accountIds.map(id => ({ id, email: `${id}@example.invalid`,
        name: "Synthetic privacy fixture", role: id === ownerId ? "owner" as const : "landlord" as const })));
      await db.insert(tenantsTable).values({ id: tenantId, clientId: accountId, name: "Synthetic tenant only", rent: 1, deposit: 0,
        moveInDate: "2020-01-01", agreementDate: "2020-01-01", leaseEndDate: "2020-12-01", documents: [{ kind: "PAN card", name: "synthetic.pdf", documentId }] });
      await db.insert(privateDocumentsTable).values({ id: documentId, clientId: accountId, objectPath: path, name: "synthetic.pdf", contentType: "application/pdf", size: 1 });
      f.versions.set(path.slice(1), [1, 2]);
      assert.equal(UploadTenantDocumentBody.safeParse({ name: "synthetic.pdf", size: 1, contentType: "application/pdf", kind: "PAN card" }).success, false);
      await assert.rejects(recordConsent(accountId, documentId, { ...evidence, necessary: false }), /true|Invalid/);
      await assert.rejects(recordConsent(accountId, documentId, { ...evidence, validUntil: "2026-02-30" }), /valid/);
      for (const operation of [
        () => privacyDocuments(foreignId, tenantId),
        () => recordConsent(foreignId, documentId, evidence),
        () => withdrawConsent(foreignId, documentId),
      ]) await assert.rejects(operation, error => error instanceof BillingError && error.status === 404);
      await assert.rejects(assertDocumentOrdinaryAccess(path, "signed_read"), /consent/);
      await recordConsent(accountId, documentId, evidence, "PAN card");
      await assertDocumentOrdinaryAccess(path, "signed_read");
      await assertDocumentOrdinaryAccess(path, "signed_read");
      const [audit] = await db.select().from(documentAccessAuditTable).where(eq(documentAccessAuditTable.documentRef, documentId));
      assert.equal(audit.count, 2);
      assert.notEqual(audit.actorRef, accountId);
      assert.ok(!Object.keys(audit).some(k => /name|number|url|content/i.test(k)));
      // Agreement expiry by itself is NOT move-out and queues no expiry review.
      assert.equal((await scanDueReviews(undefined, accountId)).queued, 0);
      await db.update(documentConsentTable).set({ validUntil: "2020-01-01" }).where(eq(documentConsentTable.documentId, documentId));
      await assert.rejects(assertDocumentOrdinaryAccess(path, "signed_read"), /expiry/);
      assert.equal((await scanDueReviews(undefined, accountId)).queued, 1);
      assert.equal((await scanDueReviews(undefined, accountId)).queued, 0);
      const [expiryCase] = await db.select().from(tenantPrivacyRequestsTable).where(eq(tenantPrivacyRequestsTable.documentId, documentId));
      caseIds.push(expiryCase.id);
      await assert.rejects(reviewPrivacyCase(expiryCase.id, foreignId, { decision: "close_review", reason: basis, legalBasis: basis }), /owner/);
      await assert.rejects(reviewPrivacyCase(expiryCase.id, ownerId, { decision: "close_review", reason: basis, legalBasis: basis }), /expiry/);
      await recordConsent(accountId, documentId, evidence, "PAN card");
      assert.equal((await reviewPrivacyCase(expiryCase.id, ownerId, { decision: "close_review", reason: basis, legalBasis: basis })).status, "completed");
      const withdrawal = await withdrawConsent(accountId, documentId);
      caseIds.push(withdrawal.id);
      assert.equal((await withdrawConsent(accountId, documentId)).id, withdrawal.id);
      await assert.rejects(assertDocumentOrdinaryAccess(path, "signed_read"), /consent/);
      await assert.rejects(recordConsent(accountId, documentId, evidence), /Withdrawn/);
      await assert.rejects(reviewPrivacyCase(withdrawal.id, ownerId, { decision: "hold", reason: basis, reviewAt: "2000-01-01T00:00:00Z" }), /future/);
      const future = new Date(Date.now() + 86400000).toISOString();
      const held = await reviewPrivacyCase(withdrawal.id, ownerId, { decision: "hold", reason: basis, reviewAt: future });
      assert.equal(held.status, "hold");
      await assert.rejects(reviewPrivacyCase(withdrawal.id, ownerId, { decision: "approve_erasure", reason: basis, legalBasis: basis }), /Release/);
      const purpose = await reviewPrivacyCase(withdrawal.id, ownerId, { decision: "record_review_purpose", reason: "Synthetic review purpose only.", legalBasis: basis });
      assert.equal(purpose.status, "hold"); assert.equal(purpose.reason, basis); assert.equal(purpose.reviewAt?.toISOString(), future);
      await assert.rejects(reviewPrivacyCase(withdrawal.id, ownerId, { decision: "release_hold", reason: basis }), /release decision/);
      await reviewPrivacyCase(withdrawal.id, ownerId, { decision: "release_hold", reason: basis, releaseDecision: "Synthetic documented release only." });
      const processing = await reviewPrivacyCase(withdrawal.id, ownerId, { decision: "approve_erasure", reason: basis, legalBasis: basis });
      assert.equal(processing.status, "processing"); assert.equal(f.versions.get(path.slice(1))?.length, 2);
      await assert.rejects(reviewPrivacyCase(withdrawal.id, ownerId, { decision: "record_review_purpose", reason: basis, legalBasis: basis }), /only a safe retry/);
      await db.update(tenantPrivacyRequestsTable).set({ processingAt: new Date(0) }).where(eq(tenantPrivacyRequestsTable.id, withdrawal.id));
      tenantPrivacyDependencies.recordIntent = async () => { throw new Error("Synthetic ledger outage"); };
      await assert.rejects(reviewPrivacyCase(withdrawal.id, ownerId, { decision: "approve_erasure", reason: basis, legalBasis: basis }), /storage is unavailable/);
      assert.equal((await db.select().from(privateDocumentsTable).where(eq(privateDocumentsTable.id, documentId))).length, 1);
      tenantPrivacyDependencies.recordIntent = original.recordIntent;
      const snapshot = (await db.select().from(privateDocumentsTable).where(eq(privateDocumentsTable.id, documentId)))[0];
      const consentSnapshot = (await db.select().from(documentConsentTable).where(eq(documentConsentTable.documentId, documentId)))[0];
      assert.equal((await reviewPrivacyCase(withdrawal.id, ownerId, { decision: "approve_erasure", reason: basis, legalBasis: basis })).status, "completed");
      assert.equal(f.versions.get(path.slice(1))?.length ?? 0, 0);
      assert.equal((await db.select().from(documentConsentTable).where(eq(documentConsentTable.documentId, documentId))).length, 0);
      assert.deepEqual((await db.select().from(tenantsTable).where(eq(tenantsTable.id, tenantId)))[0].documents, []);
      await assertAccountNotErased(accountId); // scoped erasure MUST NOT erase its landlord
      const intent = (await readErasureIntents()).find(i => i.requestId === withdrawal.id)!;
      assert.equal(intent.kind, "erase_document");
      await db.insert(privateDocumentsTable).values(snapshot);
      await db.insert(documentConsentTable).values(consentSnapshot);
      await db.update(tenantsTable).set({ documents: [{ kind: "PAN card", name: "synthetic.pdf", documentId }] }).where(eq(tenantsTable.id, tenantId));
      f.versions.set(path.slice(1), [3]);
      await assert.rejects(privateFileMetadata(path), /erased/i);
      await replayAccountErasure(intent);
      await verifyAccountErasure(intent);
      assert.equal((await db.select().from(clientAccountsTable).where(eq(clientAccountsTable.id, accountId))).length, 1);
      const retryPath = `/synthetic-documents/private/kyc/${retryDocumentId}`;
      await db.insert(privateDocumentsTable).values({ id: retryDocumentId, clientId: accountId, objectPath: retryPath,
        name: "synthetic-retry.pdf", contentType: "application/pdf", size: 1 });
      await recordConsent(accountId, retryDocumentId, evidence, "PAN card");
      await db.update(tenantsTable).set({ documents: [{ kind: "PAN card", name: "synthetic-retry.pdf", documentId: retryDocumentId }] }).where(eq(tenantsTable.id, tenantId));
      f.versions.set(retryPath.slice(1), [1, 2]);
      const tenantSnapshot = (await db.select().from(tenantsTable).where(eq(tenantsTable.id, tenantId)))[0];
      const retryDocSnapshot = (await db.select().from(privateDocumentsTable).where(eq(privateDocumentsTable.id, retryDocumentId)))[0];
      const retryConsentSnapshot = (await db.select().from(documentConsentTable).where(eq(documentConsentTable.documentId, retryDocumentId)))[0];
      const tenantCase = await requestTenantErasure(accountId, tenantId);
      caseIds.push(tenantCase.id);
      await db.update(tenantsTable).set({ deposit: 1 }).where(eq(tenantsTable.id, tenantId));
      await assert.rejects(reviewPrivacyCase(tenantCase.id, ownerId, { decision: "approve_erasure", reason: basis, legalBasis: basis }), /Active/);
      await reviewPrivacyCase(tenantCase.id, ownerId, { decision: "approve_erasure", reason: basis, legalBasis: basis, tenancyResolution: "Synthetic lawful handover confirmed." });
      await db.update(tenantPrivacyRequestsTable).set({ processingAt: new Date(0) }).where(eq(tenantPrivacyRequestsTable.id, tenantCase.id));
      // Fail AFTER the write-ahead intent and a real (doubled) file removal.
      // SQL rolls back, but neither the journal nor the physical removal does.
      tenantPrivacyDependencies.removeFile = async p => {
        await original.removeFile(p);
        throw new Error("Synthetic post-removal failure");
      };
      await assert.rejects(reviewPrivacyCase(tenantCase.id, ownerId, { decision: "approve_erasure", reason: basis, legalBasis: basis }), /post-removal failure/);
      assert.equal(await tenantHasErasureIntent(tenantId), true);
      assert.equal(await tenantIsErased(tenantId), false, "write-ahead protection must not hide an unfinished tenant erasure");
      assert.equal((await db.select().from(tenantsTable).where(eq(tenantsTable.id, tenantId))).length, 1);
      assert.equal((await privacyDocuments(accountId, tenantId))[0].id, retryDocumentId);
      const pending = (await listPrivacyCaseDtos(accountId)).find(c => c.id === tenantCase.id);
      assert.equal(pending?.status, "processing");
      assert.equal(pending?.documents[0].id, retryDocumentId, "owner list must remain available for retry");
      tenantPrivacyDependencies.removeFile = original.removeFile;
      await reviewPrivacyCase(tenantCase.id, ownerId, { decision: "approve_erasure", reason: basis, legalBasis: basis });
      assert.equal(await tenantIsErased(tenantId), true);
      assert.equal((await db.select().from(tenantsTable).where(eq(tenantsTable.id, tenantId))).length, 0);
      // Even an older restored processing case remains listable to the owner
      // when external completion proof hides its resurrected tenant profile.
      await db.insert(tenantsTable).values(tenantSnapshot);
      await db.insert(privateDocumentsTable).values(retryDocSnapshot);
      await db.insert(documentConsentTable).values(retryConsentSnapshot);
      await db.update(tenantPrivacyRequestsTable).set({ status: "processing", tenantId, processingAt: new Date(0) }).where(eq(tenantPrivacyRequestsTable.id, tenantCase.id));
      f.versions.set(retryPath.slice(1), [3]);
      await assert.rejects(privacyDocuments(accountId, tenantId), /erased/);
      assert.equal((await listPrivacyCaseDtos(accountId)).find(c => c.id === tenantCase.id)?.documents[0].id, retryDocumentId);
      const tenantIntent = (await readErasureIntents()).find(i => i.requestId === tenantCase.id)!;
      await replayAccountErasure(tenantIntent);
      await verifyAccountErasure(tenantIntent);
      assert.equal((await db.select().from(tenantsTable).where(eq(tenantsTable.id, tenantId))).length, 0);
      await assertAccountNotErased(accountId);
      const events = await db.select().from(retentionAuditTable).where(inArray(retentionAuditTable.requestId, caseIds));
      assert.ok(events.length >= 8);
    });
  } finally {
    Object.assign(tenantPrivacyDependencies, original);
    await db.delete(tenantPrivacyRequestsTable).where(inArray(tenantPrivacyRequestsTable.accountId, accountIds));
    await db.delete(documentAccessAuditTable).where(inArray(documentAccessAuditTable.documentRef, [documentId, retryDocumentId]));
    await db.delete(retentionAuditTable).where(inArray(retentionAuditTable.actorId, accountIds));
    if (caseIds.length) await db.delete(retentionAuditTable).where(inArray(retentionAuditTable.requestId, caseIds));
    await db.delete(clientAccountsTable).where(inArray(clientAccountsTable.id, accountIds));
    await pool.end();
  }
});
