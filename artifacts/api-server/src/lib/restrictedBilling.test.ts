import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import express from "express";
import { eq } from "drizzle-orm";
import { db, pool, clientAccountsTable, deletionRequestsTable, billingAccountsTable, billingReceiptsTable } from "@workspace/db";
import { getBillingForAuthenticatedAccount, retiredBillingAction } from "../routes/billingHistory";

test("restricted stored history stays private and retired billing cannot report cancellation", async () => {
  assert.notEqual(process.env.NODE_ENV, "production", "Synthetic development fixture only.");
  const id = `restricted_billing_test_${randomUUID()}`;
  const requestId = randomUUID();
  const receiptId = `private_receipt_${randomUUID()}`;
  await db.insert(clientAccountsTable).values({ id, email: `${id}@example.test`, name: "Synthetic billing privacy test", subscriptionStatus: "paused" });
  await db.insert(billingAccountsTable).values({
    accountId: id, planId: "basic", membershipId: `synthetic_${id}`, status: "active", providerStatus: "active",
    expectedAmount: 98765, manageUrl: "https://retired.example.test/private-history",
    periodEnd: new Date("2030-03-04"), paidThrough: new Date("2030-03-04"),
  });
  await db.insert(billingReceiptsTable).values({ id: receiptId, accountId: id, amount: "98765", currency: "inr", status: "paid", paidAt: new Date("2020-02-03"), createdAt: new Date("2020-02-03") });
  await db.insert(deletionRequestsTable).values({ id: requestId, accountId: id, status: "financial_review", accessClosedAt: new Date(), financialReviewAt: new Date("2030-01-01") });
  const app = express();
  // A trusted authenticated-account test harness, not a production login bypass.
  // The production routes still require Clerk and derive this context server-side.
  app.use((req, res, next) => {
    if (req.header("x-synthetic-session") !== id) { res.sendStatus(401); return; }
    res.locals.account = { id, role: "landlord" }; next();
  });
  app.get("/api/billing", getBillingForAuthenticatedAccount);
  app.post("/api/billing/cancel", retiredBillingAction);
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const base = `http://127.0.0.1:${address.port}`;
  const headers = { "x-synthetic-session": id };
  function assertRedacted(body: Record<string, unknown>) {
    assert.equal(body.accessRestricted, true);
    assert.deepEqual(body.receipts, []);
    for (const field of ["planId", "billingInterval", "periodEnd", "paidThrough", "billedAmount", "tenantAllowance", "manageUrl", "checkoutUrl", "checkoutPlanId"]) assert.equal(body[field], null, field);
    assert.equal(body.configured, false);
    const text = JSON.stringify(body);
    for (const forbidden of [receiptId, "98765", "2020-02-03", "2030-03-04", "private-history"]) assert.ok(!text.includes(forbidden));
  }
  try {
    assert.equal((await fetch(`${base}/api/billing`)).status, 401);
    for (const status of ["financial_review", "hold", "processing"] as const) {
      await db.update(deletionRequestsTable).set({ status }).where(eq(deletionRequestsTable.id, requestId));
      const response = await fetch(`${base}/api/billing`, { headers });
      assert.equal(response.status, 200);
      assert.match(response.headers.get("cache-control") ?? "", /no-store/);
      assertRedacted(await response.json() as Record<string, unknown>);
    }
    const cancelled = await fetch(`${base}/api/billing/cancel`, { method: "POST", headers });
    assert.equal(cancelled.status, 410);
    assert.match(JSON.stringify(await cancelled.json()), /No purchase or cancellation was made/);
    const [receipt] = await db.select().from(billingReceiptsTable).where(eq(billingReceiptsTable.id, receiptId));
    assert.equal(receipt.amount, "98765.00", "restriction must not alter retained records");
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    await db.delete(deletionRequestsTable).where(eq(deletionRequestsTable.id, requestId));
    await db.delete(billingReceiptsTable).where(eq(billingReceiptsTable.accountId, id));
    await db.delete(billingAccountsTable).where(eq(billingAccountsTable.accountId, id));
    await db.delete(clientAccountsTable).where(eq(clientAccountsTable.id, id));
    await pool.end();
  }
});
