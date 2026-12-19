import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { db, pool, clientAccountsTable, tenantsTable, privateDocumentsTable,
  deletionRequestsTable, managementRecordsTable, retentionAuditTable,
  billingAccountsTable, billingCheckoutsTable, billingReceiptsTable } from "@workspace/db";
import { replayAccountErasure, verifyAccountErasure, recoveryReplayDependencies } from "./recoveryReplay";
import { recordErasureIntent, readErasureIntents } from "./recoveryLedger";
import { rehearseRecovery, digest, type ErasureIntent } from "./recoveryPolicy";
import { withRecoveryStorage } from "./testing/recoveryStorageFixture";

test("synthetic SQL snapshot restore replays erasure, respects holds/financial records and detects unexpired storage copies", async () => {
  assert.notEqual(process.env.NODE_ENV, "production", "Never rehearse against production.");
  const accountId = `recovery_test_${randomUUID()}`, requestId = randomUUID(), documentId = randomUUID(), tenantId = randomUUID();
  const original = { ...recoveryReplayDependencies };
  try {
    await withRecoveryStorage(async f => {
      const objectPath = `/synthetic-documents/private/kyc/${documentId}`;
      const intent: ErasureIntent = { version: 2, kind: "erase_account", requestId, accountId,
        authorisedAt: new Date(0).toISOString(), objectPaths: [objectPath],
        documentBindings: [{ documentId, objectPath, tenantIds: [tenantId] }] };
      let providerReads = 0, identityDeletes = 0;
      recoveryReplayDependencies.reconcile = async id => {
        assert.equal(id, accountId); providerReads++;
        await db.update(billingAccountsTable).set({ verifiedAt: new Date() }).where(eq(billingAccountsTable.accountId, id));
      };
      recoveryReplayDependencies.removeIdentity = async id => { assert.equal(id, accountId); identityDeletes++; };
      await db.insert(clientAccountsTable).values({ id: accountId, email: `${accountId}@example.invalid`, name: "Synthetic recovery fixture" });
      await db.insert(tenantsTable).values({ id: tenantId, clientId: accountId, name: "Synthetic tenant", rent: 0, moveOutDate: "2020-01-01",
        documents: [{ documentId, kind: "PAN card", name: "synthetic.pdf" }] });
      await db.insert(privateDocumentsTable).values({ id: documentId, clientId: accountId, objectPath, name: "synthetic.pdf", contentType: "application/pdf", size: 1 });
       // A manually detached synthetic binding and completed unpaid checkout
       // are non-cascading references, not paid financial transactions.
       await db.insert(billingAccountsTable).values({ accountId, membershipId: null,
        planId: "plus", status: "expired", providerStatus: "canceled", verifiedAt: new Date(0) });
      await db.insert(billingCheckoutsTable).values({ id: `synthetic_checkout_${requestId}`, accountId,
        planId: "plus", purchaseUrl: "https://example.invalid/synthetic-checkout", completed: true });
      // Capture ONLY this fixture's rows; never dump or restore the shared DB.
      const accounts = await db.select().from(clientAccountsTable).where(eq(clientAccountsTable.id, accountId));
      const tenants = await db.select().from(tenantsTable).where(eq(tenantsTable.clientId, accountId));
      const documents = await db.select().from(privateDocumentsTable).where(eq(privateDocumentsTable.clientId, accountId));
      const billing = await db.select().from(billingAccountsTable).where(eq(billingAccountsTable.accountId, accountId));
      const checkouts = await db.select().from(billingCheckoutsTable).where(eq(billingCheckoutsTable.accountId, accountId));
      const key = objectPath.slice(1);
      f.versions.set(key, [1, 2]);
      await recordErasureIntent(intent);
      await replayAccountErasure(intent);
      await verifyAccountErasure(intent);
      assert.equal((await db.select().from(billingAccountsTable).where(eq(billingAccountsTable.accountId, accountId))).length, 0);
      assert.equal((await db.select().from(billingCheckoutsTable).where(eq(billingCheckoutsTable.accountId, accountId))).length, 0);
      assert.equal(identityDeletes, 1);
      assert.equal((await db.select().from(tenantsTable).where(eq(tenantsTable.clientId, accountId))).length, 0);
      // Restore the pre-erasure synthetic SQL snapshot and simulated generations.
      // The external ledger is deliberately left untouched.
      await db.delete(deletionRequestsTable).where(eq(deletionRequestsTable.id, requestId));
      await db.insert(clientAccountsTable).values(accounts);
      await db.insert(tenantsTable).values(tenants);
      await db.insert(privateDocumentsTable).values(documents);
      await db.insert(billingAccountsTable).values(billing);
      await db.insert(billingCheckoutsTable).values(checkouts);
      f.versions.set(key, [1, 2, 3]);
      const entries = await readErasureIntents();
      assert.equal(entries.length, 1);
      await db.insert(deletionRequestsTable).values({ id: requestId, accountId, status: "hold",
        holdReason: "Synthetic dispute", holdAdminId: "synthetic-authorised-reviewer",
        holdScope: "Synthetic document", holdReleaseCriteria: "Documented synthetic release",
        holdReviewAt: new Date(Date.now() + 86400000) });
      const beforeHold = providerReads;
      await assert.rejects(() => replayAccountErasure(intent), /hold/i);
      assert.equal(providerReads, beforeHold);
      assert.equal(f.versions.get(key)?.length, 3);
      // Fixture-only release; production must use the authorised review workflow.
      await db.update(deletionRequestsTable).set({ status: "requested", holdReason: null,
        holdAdminId: null, holdScope: null, holdReleaseCriteria: null, holdReviewAt: null,
        events: [{ at: new Date().toISOString(), actorId: "synthetic-authorised-reviewer", action: "release_hold", note: "Synthetic documented release decision" }],
      }).where(eq(deletionRequestsTable.id, requestId));
      const expenseId = randomUUID();
      // Actual platform payment evidence is different from landlord notebook notes.
      await db.insert(billingReceiptsTable).values({ id: expenseId, accountId, amount: "10", currency: "inr", status: "paid", createdAt: new Date() });
      await assert.rejects(() => replayAccountErasure(intent), /financial records/);
      assert.equal(f.versions.get(key)?.length, 3);
      await db.delete(billingReceiptsTable).where(eq(billingReceiptsTable.id, expenseId));
       await db.update(billingAccountsTable).set({ membershipId: `synthetic_membership_${requestId}`, providerStatus: "active" }).where(eq(billingAccountsTable.accountId, accountId));
      await assert.rejects(() => replayAccountErasure(intent), /provider termination/);
      assert.equal(f.versions.get(key)?.length, 3);
       await db.update(billingAccountsTable).set({ providerStatus: "canceled" }).where(eq(billingAccountsTable.accountId, accountId));
       await assert.rejects(() => replayAccountErasure(intent), /provider termination/);
       // Fixture-only manual resolution; never treat a stored status as proof.
       await db.update(billingAccountsTable).set({ membershipId: null }).where(eq(billingAccountsTable.accountId, accountId));
      await db.update(billingCheckoutsTable).set({ completed: false }).where(eq(billingCheckoutsTable.accountId, accountId));
      await assert.rejects(() => replayAccountErasure(intent), /unresolved checkout/);
      assert.equal(f.versions.get(key)?.length, 3);
      await db.update(billingCheckoutsTable).set({ completed: true }).where(eq(billingCheckoutsTable.accountId, accountId));
      const control = { state: "locked" as const, epoch: randomUUID(), lockedAt: new Date(0).toISOString(), approvalRef: "synthetic approval only" };
      const adapter = { readControl: async () => control, readIntents: readErasureIntents,
        replay: replayAccountErasure, verify: verifyAccountErasure };
      f.setSoftCopies(1);
      await assert.rejects(() => rehearseRecovery(adapter, digest(entries)), /expiry/);
      assert.equal(control.state, "locked");
      f.setSoftCopies(0); // Simulated provider expiry, not a measured real expiry.
      const report = await rehearseRecovery(adapter, digest(entries));
      assert.equal(report.verifiedIntents, 1);
      assert.equal(report.state, "verified_not_open");
      assert.equal(control.state, "locked");
      assert.deepEqual(f.versions.get(key), []);
      assert.equal((await db.select().from(clientAccountsTable).where(eq(clientAccountsTable.id, accountId))).length, 0);
      assert.equal((await db.select().from(billingAccountsTable).where(eq(billingAccountsTable.accountId, accountId))).length, 0);
      assert.equal((await db.select().from(billingCheckoutsTable).where(eq(billingCheckoutsTable.accountId, accountId))).length, 0);
      const audit = await db.select().from(retentionAuditTable).where(eq(retentionAuditTable.requestId, requestId));
      assert.ok(audit.some(e => e.action === "recovery_erasure_replayed"));
      assert.ok(!JSON.stringify(audit).includes("synthetic.pdf"));
    });
  } finally {
    Object.assign(recoveryReplayDependencies, original);
    await db.delete(billingReceiptsTable).where(eq(billingReceiptsTable.accountId, accountId));
    await db.delete(billingCheckoutsTable).where(eq(billingCheckoutsTable.accountId, accountId));
    await db.delete(billingAccountsTable).where(eq(billingAccountsTable.accountId, accountId));
    await db.delete(clientAccountsTable).where(eq(clientAccountsTable.id, accountId));
    await db.delete(deletionRequestsTable).where(eq(deletionRequestsTable.id, requestId));
    await db.delete(retentionAuditTable).where(eq(retentionAuditTable.requestId, requestId));
    await pool.end();
  }
});
