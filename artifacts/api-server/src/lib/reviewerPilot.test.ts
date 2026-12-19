import { test } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { createReviewerPilotRouter, reviewerPilotEnabled, type PilotDependencies, type PilotIdentity } from "./reviewerPilot";

const environment = {
  NODE_ENV: "development", CLERK_SECRET_KEY: "sk_test_synthetic_fixture_only",
  REVIEWER_PILOT_ENABLED: "true", REVIEWER_PILOT_USER_ID: "synthetic-reviewer",
  REVIEWER_PILOT_USERNAME: "reviewer",
};
const identity: PilotIdentity = {
  id: "synthetic-reviewer", verifiedEmail: true, passwordEnabled: true,
  reviewerPilot: true, syntheticOnly: true, role: "landlord", active: true,
};
async function fixture(overrides: Partial<PilotDependencies> = {}) {
  const calls: string[] = [];
  const app = express();
  app.use(express.json({ limit: "4kb" }));
  app.use(createReviewerPilotRouter({
    environment: () => ({ ...environment }),
    identity: async () => ({ ...identity }),
    verifyPassword: async (id, password) => { calls.push(`verify:${id}`); return password === "synthetic-fixture-password"; },
    ticket: async (id, seconds) => { calls.push(`ticket:${id}:${seconds}`); return "synthetic-fixture-ticket"; },
    ...overrides,
  }));
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  const address = server.address();
  assert.ok(address && typeof address === "object");
  return {
    calls,
    post: (body: unknown) => fetch(`http://127.0.0.1:${address.port}/ticket`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    }),
    close: () => new Promise<void>((resolve, reject) => server.close(e => e ? reject(e) : resolve())),
  };
}
const credentials = { username: "reviewer", password: "synthetic-fixture-password" };

test("pilot is hard off in releases, deployments, live-key environments and by default", () => {
  assert.equal(reviewerPilotEnabled(environment), true);
  for (const change of [
    { NODE_ENV: "production" }, { REPLIT_DEPLOYMENT: "1" },
    { CLERK_SECRET_KEY: "sk_live_synthetic_fixture_only" }, { REVIEWER_PILOT_ENABLED: "false" },
    { REVIEWER_PILOT_USER_ID: "" }, { REVIEWER_PILOT_USERNAME: "" },
  ]) assert.equal(reviewerPilotEnabled({ ...environment, ...change }), false);
  assert.equal(reviewerPilotEnabled({}), false);
  // Replit's platform-environment label can say production in the workspace.
  // The documented published-app signal is REPLIT_DEPLOYMENT=1.
  assert.equal(reviewerPilotEnabled({ ...environment, REPLIT_ENVIRONMENT: "production" }), true);
});
test("disabled route returns 404 before invoking any authentication dependency", async () => {
  const f = await fixture({ environment: () => ({ ...environment, NODE_ENV: "production" }),
    identity: async () => { throw new Error("Must not run"); } });
  try { assert.equal((await f.post(credentials)).status, 404); assert.deepEqual(f.calls, []); }
  finally { await f.close(); }
});
test("only verified real passwords yield 60-second tickets for the fixed account", async () => {
  const f = await fixture();
  try {
    assert.equal((await f.post({ ...credentials, password: "incorrect-password" })).status, 401);
    assert.equal((await f.post({ ...credentials, username: "another-customer" })).status, 401);
    assert.equal((await f.post({ ...credentials, userId: "another-customer" })).status, 400);
    const response = await f.post(credentials);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.deepEqual(await response.json(), { ticket: "synthetic-fixture-ticket", expiresInSeconds: 60 });
    assert.deepEqual(f.calls, ["verify:synthetic-reviewer", "verify:synthetic-reviewer", "ticket:synthetic-reviewer:60"]);
  } finally { await f.close(); }
});
test("owner/customer identities, unverified email, locks and missing synthetic markers fail closed", async () => {
  for (const change of [
    { role: "owner" }, { role: "tenant" }, { syntheticOnly: false }, { reviewerPilot: false },
    { verifiedEmail: false }, { passwordEnabled: false }, { active: false }, { id: "another-user" },
  ]) {
    const f = await fixture({ identity: async () => ({ ...identity, ...change }) });
    try { assert.equal((await f.post(credentials)).status, 503); assert.deepEqual(f.calls, []); }
    finally { await f.close(); }
  }
});
test("provider failures never yield a session or expose request credentials", async () => {
  const f = await fixture({ verifyPassword: async () => { throw new Error("SECRET_PROVIDER_DETAILS"); } });
  try {
    const response = await f.post(credentials);
    assert.equal(response.status, 503);
    assert.doesNotMatch(await response.text(), /SECRET_PROVIDER_DETAILS|synthetic-fixture-password/);
    assert.deepEqual(f.calls, []);
  } finally { await f.close(); }
});
test("rate limiting prevents unlimited password and ticket requests", async () => {
  const f = await fixture();
  try {
    for (let n = 0; n < 5; n++) assert.equal((await f.post({ ...credentials, password: "incorrect-password" })).status, 401);
    assert.equal((await f.post(credentials)).status, 429);
    assert.equal(f.calls.length, 5);
  } finally { await f.close(); }
});
