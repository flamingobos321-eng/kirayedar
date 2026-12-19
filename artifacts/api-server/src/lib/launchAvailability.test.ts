import test from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import app from "../app";

test("ordinary launch needs no custom backup clearance; unauthenticated private routes remain protected", async () => {
  const saved = process.env.RECOVERY_LOCKED;
  process.env.RECOVERY_LOCKED = "true"; // Still blocks destructive recovery work.
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    assert.equal((await fetch(`${base}/api/startupz`)).status, 200);
    assert.equal((await fetch(`${base}/api/healthz`)).status, 200);
    assert.equal((await fetch(`${base}/api/admin/deletions`)).status, 401);
    for (const path of ["/api/admin/deletions/00000000-0000-4000-8000-000000000000",
      "/api/admin/tenant-privacy/00000000-0000-4000-8000-000000000000/review"]) {
      assert.equal((await fetch(`${base}${path}`, { method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision: "approve_erasure" }) })).status, 401);
    }
    assert.equal((await fetch(`${base}/api/operator/recovery/status`)).status, 404);
  } finally {
    if (saved === undefined) delete process.env.RECOVERY_LOCKED;
    else process.env.RECOVERY_LOCKED = saved;
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});
