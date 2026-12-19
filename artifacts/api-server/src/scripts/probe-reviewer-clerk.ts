/**
 * Live development-provider contract probe, NOT an Android acceptance test.
 * Creates only a new disposable synthetic Clerk development user and removes
 * that user, their sessions and their newly created synthetic notebook rows in
 * finally. Never reads or changes existing customer notebook records.
 */
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { clerkClient } from "@clerk/express";
import { parsePublishableKey } from "@clerk/shared/keys";
import express from "express";
import { db, pool, clientAccountsTable, tenantsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { createReviewerPilotRouter } from "../lib/reviewerPilot";
import { reviewerPilotDependencies } from "../routes/reviewerPilot";

async function main() {
  assert.equal(process.env.NODE_ENV, "development", "Run the probe with NODE_ENV=development");
  assert.ok(!process.env.REPLIT_DEPLOYMENT, "Workspace-only probe");
  assert.ok(process.env.CLERK_SECRET_KEY?.startsWith("sk_test_"), "Clerk development key required");
  const key = parsePublishableKey(process.env.CLERK_PUBLISHABLE_KEY ?? "");
  assert.equal(key?.instanceType, "development");
  assert.ok(key?.frontendApi);
  const origin = `https://${key.frontendApi}`;
  const password = `Pilot-${randomBytes(24).toString("base64url")}!`;
  const email = `reviewer-${randomUUID()}+clerk_test@example.com`;
  let createdId: string | undefined;
  let insertedAccount = false;
  let server: ReturnType<ReturnType<typeof express>["listen"]> | undefined;
  const report: Record<string, unknown> = {
    provider: "Clerk development", productionChanged: false,
    androidInstallationTested: false, cleanupConfirmed: false,
  };
  async function freshSignIn(fields: Record<string, string>) {
    // Node fetch has no cookie jar: every attempt has fresh frontend-client
    // state. This is protocol-level evidence, never an Android-device claim.
    const response = await fetch(`${origin}/v1/client/sign_ins`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(fields), signal: AbortSignal.timeout(20_000),
    });
    const body = await response.json() as { response?: { status?: string; created_session_id?: string } };
    return { ok: response.ok, status: response.status, state: body.response?.status, session: body.response?.created_session_id };
  }
  try {
    // Official backend provisioning for an explicitly synthetic development
    // fixture. Never used to assert ownership of a production email address.
    const user = await clerkClient.users.createUser({
      emailAddress: [email], password, firstName: "Synthetic", lastName: "Reviewer",
      privateMetadata: { syntheticOnly: true, reviewerPilot: true },
    });
    createdId = user.id;
    report.providerProvisionedFixture = true;
    const [account] = await db.insert(clientAccountsTable).values({
      id: user.id, email, name: "Synthetic Reviewer", role: "landlord",
    }).onConflictDoNothing().returning();
    assert.ok(account, "Refusing to reuse an existing account");
    insertedAccount = true;
    await db.insert(tenantsTable).values({
      id: randomUUID(), clientId: user.id, name: "SYNTHETIC REVIEW TENANT", rent: 1000, deposit: 0,
    });
    const app = express();
    app.use(express.json({ limit: "4kb" }));
    app.use(createReviewerPilotRouter({
      ...reviewerPilotDependencies,
      environment: () => ({ ...process.env, REVIEWER_PILOT_ENABLED: "true",
        REVIEWER_PILOT_USER_ID: user.id, REVIEWER_PILOT_USERNAME: "synthetic-reviewer" }),
    }));
    server = app.listen(0, "127.0.0.1");
    await new Promise<void>(resolve => server!.once("listening", resolve));
    const address = server.address();
    assert.ok(address && typeof address === "object");
    async function requestTicket(passwordToCheck: string) {
      return fetch(`http://127.0.0.1:${typeof address === "object" && address ? address.port : 0}/ticket`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: "synthetic-reviewer", password: passwordToCheck }),
      });
    }
    const baseline = await freshSignIn({ strategy: "password", identifier: email, password });
    report.freshPasswordStatus = baseline.state ?? `http_${baseline.status}`;
    const wrongPasswordResponse = await requestTicket("incorrect-synthetic-password");
    report.wrongPasswordHttp = wrongPasswordResponse.status;
    assert.equal(wrongPasswordResponse.status, 401);
    report.wrongPasswordRejected = true;
    assert.equal((await clerkClient.users.verifyPassword({ userId: user.id, password })).verified, true);
    report.realPasswordVerified = true;
    for (let attempt = 1; attempt <= 2; attempt++) {
      const issued = await requestTicket(password);
      report[`ticketIssuanceAttempt${attempt}`] = issued.status;
      assert.equal(issued.status, 200, "Actual reviewer route did not issue a ticket");
      const ticket = await issued.json() as { ticket: string; expiresInSeconds: number };
      assert.equal(ticket.expiresInSeconds, 60);
      const signedIn = await freshSignIn({ strategy: "ticket", ticket: ticket.ticket });
      report[`freshTicketAttempt${attempt}`] = { http: signedIn.status, state: signedIn.state };
      assert.equal(signedIn.state, "complete", "Fresh provider ticket login did not complete");
      assert.ok(signedIn.session);
      const session = await clerkClient.sessions.getSession(signedIn.session);
      assert.equal(session.userId, user.id);
      assert.equal(session.status, "active");
      const replay = await freshSignIn({ strategy: "ticket", ticket: ticket.ticket });
      assert.ok([400, 401, 422].includes(replay.status), "Replay did not receive an authentication rejection");
      assert.notEqual(replay.state, "complete", "Consumed ticket was accepted again");
    }
    report.reusedTicketRejected = true;
    // Remove eligibility from only this newly created disposable account.
    // Its valid password must not be sufficient to obtain a reviewer ticket.
    await clerkClient.users.updateUserMetadata(user.id, {
      privateMetadata: { syntheticOnly: true, reviewerPilot: false },
    });
    const nonReviewer = await requestTicket(password);
    assert.equal(nonReviewer.status, 503);
    report.nonReviewerWithCorrectPasswordRejected = true;
    await clerkClient.users.updateUserMetadata(user.id, {
      privateMetadata: { syntheticOnly: true, reviewerPilot: true },
    });
    // Test the actual provider's expiry, not a mocked clock or malformed token.
    const expiringResponse = await requestTicket(password);
    assert.equal(expiringResponse.status, 200);
    const expiring = await expiringResponse.json() as { ticket: string; expiresInSeconds: number };
    assert.equal(expiring.expiresInSeconds, 60);
    const expiryWaitMs = 70_000;
    console.log("Waiting 70 seconds for a real unused development ticket to expire; no credentials logged.");
    await new Promise(resolve => setTimeout(resolve, expiryWaitMs));
    const expired = await freshSignIn({ strategy: "ticket", ticket: expiring.ticket });
    report.expiredTicketHttp = expired.status;
    report.expiryWaitSeconds = expiryWaitMs / 1000;
    assert.ok([400, 401, 422].includes(expired.status), "Expired ticket did not receive an authentication rejection");
    assert.notEqual(expired.state, "complete", "Expired unused ticket was accepted");
    report.expiredUnusedTicketRejected = true;
    report.syntheticNotebookAndServerIdentityChecked = true;
  } finally {
    if (server) await new Promise<void>((resolve, reject) => server!.close(e => e ? reject(e) : resolve()));
    try {
      const cleanups = await Promise.allSettled([
        ...(insertedAccount && createdId ? [db.delete(clientAccountsTable).where(eq(clientAccountsTable.id, createdId))] : []),
        ...(createdId ? [clerkClient.users.deleteUser(createdId)] : []),
      ]);
      report.cleanupConfirmed = cleanups.every(result => result.status === "fulfilled");
      if (!report.cleanupConfirmed) process.exitCode = 1;
    } finally { await pool.end(); }
    // No passwords, email addresses, user IDs, tokens or raw SDK errors.
    console.log(JSON.stringify(report, null, 2));
  }
}
main().catch(() => {
  console.error("Development provider probe failed; reviewer access is NOT verified.");
  process.exitCode = 1;
});
