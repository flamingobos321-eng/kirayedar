import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import express from "express";
import { requireDeletionOwner } from "../routes/privacy";
import { eq, inArray } from "drizzle-orm";
import {
  db, pool, clientAccountsTable, deletionRequestsTable, privateDocumentsTable,
  tenantsTable, managementRecordsTable, billingAccountsTable, billingCheckoutsTable, billingReceiptsTable, retentionAuditTable,
} from "@workspace/db";
import { assertDeletionAllowed, billingIsTerminated, LINK_DRAIN_MS } from "./deletionPolicy";
import { createDeletionRequest, processDeletion as processReviewedDeletion, deletionDependencies } from "./deletionService";

test("owner middleware cannot be bypassed with case or trailing-slash variants", async () => {
  const app = express();
  let role: string | undefined = "landlord";
  app.use((_req, res, next) => { res.locals.account = role ? { role } : undefined; next(); });
  app.use("/admin/deletions", requireDeletionOwner);
  app.use((_req, res) => { res.sendStatus(200); });
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  const address = server.address();
  assert.ok(address && typeof address === "object");
  try {
    for (const r of ["landlord", undefined]) {
      role = r;
      for (const path of ["/admin/deletions", "/ADMIN/DELETIONS", "/Admin/Deletions/", "/ADMIN/DELETIONS/financial-policy", "/admin/deletions/financial-audit", `/ADMIN/DELETIONS/${randomUUID()}`]) {
        for (const method of ["GET", "POST"]) {
          const response = await fetch(`http://127.0.0.1:${address.port}${path}`, { method });
          assert.equal(response.status, 403, `${method} ${path} must enforce owner role`);
        }
      }
    }
    role = "owner";
    assert.equal((await fetch(`http://127.0.0.1:${address.port}/ADMIN/DELETIONS`)).status, 200);
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});

test("deletion safety policy never treats a scheduled cancellation or expired access as termination", () => {
  assert.throws(() => assertDeletionAllowed("owner", 1), /transfer/);
  assert.throws(() => assertDeletionAllowed("owner", 0), /transfer/);
  assert.doesNotThrow(() => assertDeletionAllowed("owner", 2));
  assert.doesNotThrow(() => assertDeletionAllowed("landlord", 1));
  for (const status of [undefined, null, "active", "past_due", "canceling", "trialing"]) assert.equal(billingIsTerminated(status), false);
  assert.equal(billingIsTerminated("canceled"), true);
  assert.equal(billingIsTerminated("expired"), true);
});

test("synthetic deletion workflow preserves bindings on failure and erases only its reviewed account", async () => {
  assert.notEqual(process.env.NODE_ENV, "production", "Never run against production.");
  const prefix = `deletion_test_${randomUUID()}`;
  const ids: string[] = [];
  const requests: string[] = [];
  const original = { ...deletionDependencies };
  let ledgerFails = false;
  deletionDependencies.recordIntent = async intent => {
    assert.ok(intent.accountId.startsWith(prefix));
    assert.ok(intent.objectPaths.every(path => path.startsWith("/synthetic/")));
    if (ledgerFails) throw new Error("Synthetic independent ledger unavailable");
  };
  const removedFiles: string[] = [];
  const removedIdentities: string[] = [];
  let fileFails = false;
  let identityFails = false;
  let adminId = "";
  const processDeletion = (id: string, decision: "legal_hold" | "release_hold" | "no_retention_required" | "financial_review") =>
    processReviewedDeletion(id, decision, adminId, {
      reason: "Synthetic documented case-specific legal review decision.",
      holdScope: "Synthetic case: only necessary rental transaction records.",
      holdReleaseCriteria: "Synthetic legal matter resolved and no continuing obligation confirmed.",
      reviewAt: new Date(Date.now() + 86400000).toISOString(),
      tenancyResolution: "Synthetic case: no lawful continuing obligation; all handovers reviewed.",
    });
  deletionDependencies.removeFile = async path => {
    assert.ok(path.startsWith("/synthetic/"));
    if (fileFails) throw new Error("Synthetic storage failure");
    removedFiles.push(path);
  };
  deletionDependencies.removeIdentity = async id => {
    assert.ok(ids.includes(id));
    if (identityFails) throw new Error("Synthetic Clerk failure");
    removedIdentities.push(id);
  };
  async function seed() {
    const id = `${prefix}_${ids.length}`;
    ids.push(id);
    await db.insert(clientAccountsTable).values({ id, email: `${id}@example.test`, name: "Synthetic deletion test" });
    return id;
  }
  async function ready(id: string) {
    const request = await createDeletionRequest(id);
    requests.push(request.id);
    const frozen = await processDeletion(request.id, "no_retention_required");
    assert.equal(frozen.status, "processing");
    assert.equal(removedIdentities.length, 0);
    await db.update(deletionRequestsTable).set({ processingAt: new Date(Date.now() - LINK_DRAIN_MS - 1000) }).where(eq(deletionRequestsTable.id, request.id));
    return request.id;
  }
  try {
    adminId = await seed();
    await db.update(clientAccountsTable).set({ role: "owner" }).where(eq(clientAccountsTable.id, adminId));
    const protectedId = await seed();
    await db.insert(tenantsTable).values({ id: randomUUID(), clientId: protectedId, name: "Synthetic active tenancy", rent: 10 });
    await assert.rejects(() => createDeletionRequest(protectedId), /Active or unconfirmed/);
    const protectedRequest = await createDeletionRequest(protectedId, true);
    requests.push(protectedRequest.id);
    const financialId = await seed();
    await db.insert(tenantsTable).values({ id: randomUUID(), clientId: financialId, name: "Synthetic deposit", rent: 1, deposit: 10 });
    await db.insert(managementRecordsTable).values([
      { id: randomUUID(), clientId: financialId, kind: "payments", amount: 5, date: "1990-01-01" },
      { id: randomUUID(), clientId: financialId, kind: "expenses", amount: 5, date: "1990-01-01" },
    ]);
    await db.insert(billingReceiptsTable).values({ id: randomUUID(), accountId: financialId, amount: "10", currency: "inr", status: "paid", createdAt: new Date("1990-01-01") });
    const financialCase = await createDeletionRequest(financialId, true);
    requests.push(financialCase.id);
    await assert.rejects(() => processDeletion(financialCase.id, "no_retention_required"), /Platform financial records require/);
    assert.equal(removedIdentities.length, 0);
    const restricted = await processDeletion(financialCase.id, "financial_review");
    assert.equal(restricted.status, "financial_review");
    assert.ok(restricted.accessClosedAt && restricted.financialReviewAt);
    assert.equal(restricted.financialReviewAdminId, adminId);
    await processDeletion(financialCase.id, "legal_hold");
    assert.equal((await processDeletion(financialCase.id, "release_hold")).status, "financial_review", "hold release cannot reopen a closed workspace");
    await assert.rejects(() => processDeletion(financialCase.id, "no_retention_required"), /Platform financial records require/);
    assert.equal((await db.select().from(billingReceiptsTable).where(eq(billingReceiptsTable.accountId, financialId))).length, 1);
    const financialAudit = await db.select().from(retentionAuditTable).where(eq(retentionAuditTable.requestId, financialCase.id));
    assert.ok(financialAudit.some(e => e.action === "financial_erasure_blocked"));
    assert.ok(financialAudit.some(e => e.action === "account_access_closed_for_financial_review"));
    assert.ok(financialAudit.some(e => e.action === "legal_hold_released"));
    assert.ok(financialAudit.every(e => !JSON.stringify(e).includes("Synthetic deposit")), "durable audit excludes tenant names and document contents");
    const id = await seed();
    const first = await createDeletionRequest(id);
    requests.push(first.id);
    assert.equal((await createDeletionRequest(id)).id, first.id, "double taps reuse one request");
    await assert.rejects(() => processReviewedDeletion(first.id, "legal_hold", id, {
      reason: "Synthetic landlord must never authorise its own legal hold.",
      reviewAt: new Date(Date.now() + 86400000).toISOString(),
    }), /administrator required/);
    const held = await processDeletion(first.id, "legal_hold");
    assert.equal(held.status, "hold");
    assert.equal(held.holdAdminId, adminId);
    assert.ok(held.holdReason && held.holdReviewAt);
    await assert.rejects(() => processDeletion(first.id, "no_retention_required"), /release the legal hold/);
    const released = await processDeletion(first.id, "release_hold");
    assert.equal(released.status, "requested");
    assert.equal(released.holdReason, null);
    assert.ok(released.events.some(e => e.action === "release_hold"));
    assert.equal(removedFiles.length, 0);
    assert.equal((await db.select().from(clientAccountsTable).where(eq(clientAccountsTable.id, id)))[0].subscriptionStatus, "paused");
    const requestId = await ready(id);
    const documentId = randomUUID();
    await db.insert(privateDocumentsTable).values({ id: documentId, clientId: id, objectPath: `/synthetic/${id}/kyc`, name: "Synthetic KYC", contentType: "application/pdf", size: 10 });
    await db.insert(tenantsTable).values({ id: randomUUID(), clientId: id, name: "Synthetic tenant", rent: 10 });
    await db.insert(managementRecordsTable).values({ id: randomUUID(), clientId: id, kind: "properties", amount: 0, note: "Synthetic only" });
    await db.insert(billingAccountsTable).values({ accountId: id, planId: "basic", membershipId: `mem_${id}`, providerStatus: "active", status: "expired", cancelAtPeriodEnd: true });
    await assert.rejects(() => processDeletion(requestId, "no_retention_required"), /manual reconciliation/);
    assert.equal(removedFiles.length, 0);
    await db.update(billingAccountsTable).set({ membershipId: null, providerStatus: "canceled" }).where(eq(billingAccountsTable.accountId, id));
    const checkoutId = randomUUID();
    await db.insert(billingCheckoutsTable).values({ id: checkoutId, accountId: id, planId: "basic", purchaseUrl: "https://example.test/checkout" });
    await assert.rejects(() => processDeletion(requestId, "no_retention_required"), /unresolved checkout/);
    // Simulate a provider-confirmed resolved checkout, not elapsed time.
    await db.update(billingCheckoutsTable).set({ completed: true }).where(eq(billingCheckoutsTable.id, checkoutId));
    ledgerFails = true;
    await assert.rejects(() => processDeletion(requestId, "no_retention_required"), /ledger unavailable/);
    assert.equal(removedFiles.length, 0);
    assert.equal(removedIdentities.length, 0);
    ledgerFails = false;
    fileFails = true;
    await assert.rejects(() => processDeletion(requestId, "no_retention_required"), /storage failure/);
    assert.equal(removedIdentities.length, 0, "do not remove Clerk identity when file cleanup fails");
    assert.equal((await db.select().from(privateDocumentsTable).where(eq(privateDocumentsTable.clientId, id))).length, 1);
    fileFails = false;
    identityFails = true;
    await assert.rejects(() => processDeletion(requestId, "no_retention_required"), /Clerk failure/);
    assert.equal((await db.select().from(billingAccountsTable).where(eq(billingAccountsTable.accountId, id))).length, 1, "retain billing binding on identity failure");
    identityFails = false;
    const completed = await processDeletion(requestId, "no_retention_required");
    assert.equal(completed.status, "completed");
    assert.equal(completed.accountId, null);
    assert.deepEqual(completed.events, []);
    assert.equal(completed.holdAdminId, null);
    assert.equal(completed.tenancyResolution, null);
    assert.ok(completed.completedAt);
    assert.ok((await db.select().from(retentionAuditTable).where(eq(retentionAuditTable.requestId, requestId))).some(e => e.action === "reviewed_erasure_completed"), "minimal audit survives account deletion");
    assert.equal((await db.select().from(clientAccountsTable).where(eq(clientAccountsTable.id, id))).length, 0);
    for (const table of [tenantsTable, privateDocumentsTable, managementRecordsTable]) {
      assert.equal((await db.select().from(table).where(eq(table.clientId, id))).length, 0);
    }
    for (const table of [billingAccountsTable, billingCheckoutsTable, billingReceiptsTable]) {
      assert.equal((await db.select().from(table).where(eq(table.accountId, id))).length, 0);
    }
    assert.equal((await db.select().from(clientAccountsTable).where(eq(clientAccountsTable.id, protectedId))).length, 1);
    assert.equal((await processDeletion(requestId, "no_retention_required")).status, "completed", "completion is idempotent");
  } finally {
    Object.assign(deletionDependencies, original);
    if (requests.length) await db.delete(retentionAuditTable).where(inArray(retentionAuditTable.requestId, requests));
    if (requests.length) await db.delete(deletionRequestsTable).where(inArray(deletionRequestsTable.id, requests));
    if (ids.length) {
      await db.delete(billingReceiptsTable).where(inArray(billingReceiptsTable.accountId, ids));
      await db.delete(billingCheckoutsTable).where(inArray(billingCheckoutsTable.accountId, ids));
      await db.delete(billingAccountsTable).where(inArray(billingAccountsTable.accountId, ids));
      await db.delete(clientAccountsTable).where(inArray(clientAccountsTable.id, ids));
    }
    await pool.end();
  }
});
