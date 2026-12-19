import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import app from "../app";

test("pre-gate operator path fails closed, denies wrong bearer, and never opens access", async t => {
  const original = {
    NODE_ENV: process.env.NODE_ENV, REPLIT_DEPLOYMENT: process.env.REPLIT_DEPLOYMENT,
    RECOVERY_OPERATOR_TOKEN: process.env.RECOVERY_OPERATOR_TOKEN,
    RECOVERY_LOCKED: process.env.RECOVERY_LOCKED,
  };
  const restore = () => {
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  };
  t.after(restore);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(async () => {
    server.closeAllConnections();
    await new Promise<void>(resolve => server.close(() => resolve()));
  });
  const origin = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const call = (action: string, credential?: string, body: object = {}) =>
    fetch(`${origin}/api/operator/recovery/${action}`, {
      method: "POST", headers: {
        "content-type": "application/json",
        ...(credential ? { authorization: `Bearer ${credential}` } : {}),
      },
      body: JSON.stringify(body),
    });
  const token = "c".repeat(64); // Synthetic test credential; not saved in Secrets.
  process.env.NODE_ENV = "development";
  process.env.REPLIT_DEPLOYMENT = "0";
  process.env.RECOVERY_OPERATOR_TOKEN = token;
  assert.equal((await call("status", token)).status, 404);
  assert.equal((await fetch(`${origin}/api/operator/recovery/`)).status, 404);

  process.env.NODE_ENV = "production";
  process.env.REPLIT_DEPLOYMENT = "1";
  process.env.RECOVERY_LOCKED = "true";
  delete process.env.RECOVERY_OPERATOR_TOKEN;
  assert.equal((await call("status", token)).status, 404);
  process.env.RECOVERY_OPERATOR_TOKEN = "weak";
  assert.equal((await fetch(`${origin}/api/operator/recovery/`)).status, 404);
  process.env.RECOVERY_OPERATOR_TOKEN = token;
  assert.equal((await call("status", "d".repeat(64))).status, 401);
  const consolePage = await fetch(`${origin}/api/operator/recovery/`);
  assert.equal(consolePage.status, 200);
  assert.match(consolePage.headers.get("content-security-policy") ?? "", /default-src 'none'/);
  assert.equal(consolePage.headers.get("cache-control"), "no-store");
  const html = await consolePage.text();
  assert.match(html, /Restricted recovery checks/);
  assert.ok(!html.includes(token), "The credential must never be embedded in the console");

  const ok = await call("status", token);
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("cache-control"), "no-store");
  const status = await ok.json() as {
    customerAccessAllowed: boolean;
    explicitlyLocked: boolean;
    clearanceGrantedByThisCommand: boolean;
    blockers: string[];
  };
  assert.equal(status.customerAccessAllowed, false);
  assert.equal(status.explicitlyLocked, true);
  assert.equal(status.clearanceGrantedByThisCommand, false);
  assert.ok(status.blockers.includes("EXPLICIT_RECOVERY_LOCK"));

  assert.equal((await call("open", token)).status, 400);
  assert.equal((await call("initialize-locked", token, {
    targetFingerprint: "0".repeat(64), approvalRef: "synthetic-test",
  })).status, 503);
  assert.equal((await call("status", token)).status, 200);
  // Neither authentication nor maintenance requests bypass customer routes.
  assert.equal((await fetch(`${origin}/api/healthz`)).status, 503);
});
