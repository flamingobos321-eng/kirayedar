/**
 * Optional persistent DEVELOPMENT fixture. Supply its new password through
 * Replit Secrets as REVIEWER_PILOT_PASSWORD, never a CLI argument or source.
 * This command cannot provision a production reviewer.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { clerkClient } from "@clerk/express";
import { db, pool, clientAccountsTable, tenantsTable } from "@workspace/db";
import { eq } from "drizzle-orm";

async function main() {
  assert.equal(process.env.NODE_ENV, "development");
  assert.ok(!process.env.REPLIT_DEPLOYMENT);
  assert.ok(process.env.CLERK_SECRET_KEY?.startsWith("sk_test_"));
  const password = process.env.REVIEWER_PILOT_PASSWORD;
  assert.ok(password && password.length >= 16 && password.length <= 128,
    "Add a new 16–128 character reviewer password in Replit Secrets first.");
  const username = `reviewer-${randomUUID().slice(0, 8)}`;
  const email = `${username}+clerk_test@example.com`;
  let createdId: string | undefined;
  let inserted = false;
  try {
    const user = await clerkClient.users.createUser({
      emailAddress: [email], password, firstName: "Synthetic", lastName: "Reviewer",
      privateMetadata: { reviewerPilot: true, syntheticOnly: true },
    });
    createdId = user.id;
    const [account] = await db.insert(clientAccountsTable).values({
      id: user.id, email, name: "Synthetic Reviewer", role: "landlord",
    }).onConflictDoNothing().returning();
    assert.ok(account, "Refusing to reuse an existing account.");
    inserted = true;
    await db.insert(tenantsTable).values({
      id: randomUUID(), clientId: user.id, name: "SYNTHETIC REVIEW TENANT", rent: 1000,
    });
    console.log(JSON.stringify({
      productionChanged: false,
      developmentOnlyVariables: {
        REVIEWER_PILOT_ENABLED: "true",
        REVIEWER_PILOT_USER_ID: user.id,
        REVIEWER_PILOT_USERNAME: username,
      },
      note: "Set these variables for development only. The password is the one you supplied securely; it is not printed.",
    }, null, 2));
  } catch {
    const results = await Promise.allSettled([
      ...(inserted && createdId ? [db.delete(clientAccountsTable).where(eq(clientAccountsTable.id, createdId))] : []),
      ...(createdId ? [clerkClient.users.deleteUser(createdId)] : []),
    ]);
    console.error(results.every(r => r.status === "fulfilled")
      ? "Development fixture creation failed; newly created records were cleaned up."
      : "Development fixture creation failed; cleanup needs investigation. No existing account was selected for modification.");
    process.exitCode = 1;
  }
}
main().catch(() => {
  console.error("Development fixture refused: check development mode, development Clerk credentials and the new password secret.");
  process.exitCode = 1;
}).finally(() => pool.end());
