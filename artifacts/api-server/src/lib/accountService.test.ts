import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { clerkClient } from "@clerk/express";
import { eq, inArray } from "drizzle-orm";
import { clientAccountsTable, db, pool } from "@workspace/db";
import { getOrCreateClientAccount } from "./accountService";

test("verified signup provisions names without granting metadata privileges or renaming existing accounts", async () => {
  const prefix = `signup_test_${randomUUID().replaceAll("-", "")}`;
  const ids: string[] = [];
  const originalGetUser = clerkClient.users.getUser;
  const originalOwner = process.env.APP_OWNER_EMAIL;
  process.env.APP_OWNER_EMAIL = "owner@signup.example.test";
  let userReads = 0;
  let displayName: unknown;
  let verified = true;
  clerkClient.users.getUser = async (id) => {
    userReads++;
    return {
      firstName: null, lastName: null,
      primaryEmailAddress: {
        emailAddress: `${id}@example.test`,
        verification: { status: verified ? "verified" : "unverified" },
      },
      unsafeMetadata: { displayName, role: "owner", planId: "twenty", subscriptionStatus: "active" },
    } as unknown as Awaited<ReturnType<typeof originalGetUser>>;
  };
  try {
    for (const [index, name] of ["Asha", "Asha Devi Sharma", "  "].entries()) {
      const id = `${prefix}_${index}`;
      ids.push(id);
      displayName = name;
      const account = await getOrCreateClientAccount(id);
      assert.equal(account.name, name.trim() || id);
      assert.equal(account.role, "landlord");
      assert.equal(account.planId, "free");

      await db.update(clientAccountsTable).set({ name: "Saved account name", planId: "five" })
        .where(eq(clientAccountsTable.id, id));
      displayName = "Replacement";
      const readsBefore = userReads;
      const existing = await getOrCreateClientAccount(id);
      assert.equal(existing.name, "Saved account name");
      assert.equal(existing.planId, "five");
      assert.equal(existing.role, "landlord");
      assert.equal(userReads, readsBefore, "existing accounts do not reread profile metadata");
    }
    verified = false;
    const unverifiedId = `${prefix}_unverified`;
    ids.push(unverifiedId);
    await assert.rejects(() => getOrCreateClientAccount(unverifiedId), /verified primary email/);
    const rows = await db.select().from(clientAccountsTable).where(eq(clientAccountsTable.id, unverifiedId));
    assert.equal(rows.length, 0);
  } finally {
    clerkClient.users.getUser = originalGetUser;
    if (originalOwner === undefined) delete process.env.APP_OWNER_EMAIL;
    else process.env.APP_OWNER_EMAIL = originalOwner;
    await db.delete(clientAccountsTable).where(inArray(clientAccountsTable.id, ids));
    await pool.end();
  }
});
