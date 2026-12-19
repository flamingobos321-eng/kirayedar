import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { db, pool, clientAccountsTable, deletionRequestsTable, tenantsTable, managementRecordsTable } from "@workspace/db";
import { runDueAccountDeletions, scheduledDeletionDependencies } from "./scheduledDeletionService";
import { deletionDependencies } from "./deletionService";
import { DELETION_WINDOW_MS, SIGNED_LINK_DRAIN_MS } from "./deletionSchedule";

test("isolated 30-day worker: dry-run, disabled guard, freeze, retry, completion and unrelated account", async () => {
  assert.notEqual(process.env.NODE_ENV, "production");
  const prefix = `scheduled_synthetic_${randomUUID()}`;
  const owner = `${prefix}_owner`, landlord = `${prefix}_landlord`, unrelated = `${prefix}_unrelated`;
  const requestId = randomUUID();
  const saved = { ...deletionDependencies };
  let failIdentity = true;
  const actions: string[] = [];
  const now = Date.now();
  const deps = { ...scheduledDeletionDependencies, enabled: () => true, recoveryCheck: async () => {} };
  try {
    await db.insert(clientAccountsTable).values([
      { id: owner, email: `${owner}@example.test`, name: "Synthetic owner", role: "owner" },
      { id: landlord, email: `${landlord}@example.test`, name: "Synthetic notebook" },
      { id: unrelated, email: `${unrelated}@example.test`, name: "Unrelated synthetic notebook" },
    ]);
    await db.insert(deletionRequestsTable).values({ id: requestId, accountId: landlord,
      createdAt: new Date(now - DELETION_WINDOW_MS) });
    await db.insert(tenantsTable).values({ id: randomUUID(), clientId: landlord,
      name: "Synthetic closed tenancy", rent: 10, deposit: 10, moveOutDate: "2020-01-01" });
    await db.insert(managementRecordsTable).values([
      { id: randomUUID(), clientId: landlord, kind: "payments", amount: 10 },
      { id: randomUUID(), clientId: landlord, kind: "expenses", amount: 5 },
    ]);
    deletionDependencies.recordIntent = async intent => {
      assert.equal(intent.accountId, landlord); actions.push("intent");
    };
    deletionDependencies.removeIdentity = async id => {
      assert.equal(id, landlord);
      if (failIdentity) throw new Error("Synthetic identity outage");
      actions.push("identity");
    };
    deletionDependencies.removeFile = async () => { throw new Error("No files are seeded in this fixture"); };
    await assert.rejects(() => runDueAccountDeletions(unrelated), /owner/);
    await assert.rejects(() => runDueAccountDeletions(owner, true, now), /disabled/);
    const dry = await runDueAccountDeletions(owner, false, now);
    assert.equal(dry.outcomes.find(r => r.requestId === requestId)?.stage, "prepare");
    assert.equal((await db.select().from(deletionRequestsTable).where(eq(deletionRequestsTable.id, requestId)))[0].status, "requested");
    assert.deepEqual(actions, []);
    const prepared = await runDueAccountDeletions(owner, true, now, deps);
    assert.equal(prepared.outcomes.find(r => r.requestId === requestId)?.result, "processing");
    await db.update(deletionRequestsTable).set({ processingAt: new Date(now - SIGNED_LINK_DRAIN_MS - 1000) })
      .where(eq(deletionRequestsTable.id, requestId));
    const failed = await runDueAccountDeletions(owner, true, now, deps);
    assert.equal(failed.outcomes.find(r => r.requestId === requestId)?.result, "blocked_or_retry_required");
    assert.equal((await db.select().from(clientAccountsTable).where(eq(clientAccountsTable.id, landlord))).length, 1);
    failIdentity = false;
    const completed = await runDueAccountDeletions(owner, true, now, deps);
    assert.equal(completed.outcomes.find(r => r.requestId === requestId)?.result, "completed");
    assert.equal((await db.select().from(clientAccountsTable).where(eq(clientAccountsTable.id, landlord))).length, 0);
    assert.equal((await db.select().from(tenantsTable).where(eq(tenantsTable.clientId, landlord))).length, 0);
    assert.equal((await db.select().from(managementRecordsTable).where(eq(managementRecordsTable.clientId, landlord))).length, 0);
    assert.equal((await db.select().from(clientAccountsTable).where(eq(clientAccountsTable.id, unrelated))).length, 1);
    const journal = (await db.select().from(deletionRequestsTable).where(eq(deletionRequestsTable.id, requestId)))[0];
    assert.equal(journal.accountId, null);
    const repeat = await runDueAccountDeletions(owner, true, now, deps);
    assert.ok(!repeat.outcomes.some(r => r.requestId === requestId));
    assert.deepEqual(actions, ["intent", "intent", "identity"]);
  } finally {
    Object.assign(deletionDependencies, saved);
    await db.delete(deletionRequestsTable).where(eq(deletionRequestsTable.id, requestId));
    await db.delete(clientAccountsTable).where(inArray(clientAccountsTable.id, [owner, landlord, unrelated]));
    await pool.end();
  }
});
