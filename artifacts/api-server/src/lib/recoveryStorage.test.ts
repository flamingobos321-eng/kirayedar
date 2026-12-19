import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import express from "express";
import { once } from "node:events";
import { recordErasureIntent, readErasureIntents, verifyIntentProtection, assertAccountNotErased,
  writeRecoveryControl, recoveryControlGeneration, saveRecoveryReport, runtimeTargetFingerprint } from "./recoveryLedger";
import { privateUrl, deletePrivateFile, privateDeletionResidue } from "./privateStorage";
import { recoveryAccessGate } from "./recoveryAccess";
import { withRecoveryStorage } from "./testing/recoveryStorageFixture";
import { digest, type ErasureIntent } from "./recoveryPolicy";

const intent = (): ErasureIntent => ({ version: 1, kind: "erase_account", requestId: randomUUID(),
  accountId: `synthetic_${randomUUID()}`, authorisedAt: new Date(0).toISOString(),
  objectPaths: ["/synthetic-documents/private/kyc/synthetic-file"] });
test("external immutable intent survives rollback, denies resurrected files and purges all live generations", async () => withRecoveryStorage(async f => {
  const e = intent();
  await assert.rejects(() => deletePrivateFile(e.objectPaths[0]), "No unjournaled deletion");
  await recordErasureIntent(e);
  await recordErasureIntent(e);
  await verifyIntentProtection(e);
  assert.equal((await readErasureIntents()).length, 1);
  await assert.rejects(() => recordErasureIntent({ ...e, accountId: "different-account" }), /Conflicting/);
  // A restore revives bytes, but the independent journal was not restored.
  const key = e.objectPaths[0].replace(/^\//, "");
  f.versions.set(key, [1, 2, 3]);
  await assert.rejects(() => privateUrl(e.objectPaths[0], "GET"), /erased/);
  await assert.rejects(() => privateUrl(key, "PUT"), /erased/, "Leading slash aliases cannot bypass tombstones");
  await assert.rejects(() => assertAccountNotErased(e.accountId), /cannot be reopened/);
  await deletePrivateFile(e.objectPaths[0]);
  assert.deepEqual(f.versions.get(key), []);
  f.setSoftCopies(1);
  assert.equal((await privateDeletionResidue(e.objectPaths[0])).softDeleted, 1);
  f.setSoftCopies(0);
  assert.deepEqual(await privateDeletionResidue(e.objectPaths[0]), { liveGenerations: 0, softDeleted: 0, softDeleteSeconds: "604800" });
  f.setUnavailable(true);
  await assert.rejects(() => privateUrl(e.objectPaths[0], "GET"));
  await assert.rejects(() => recordErasureIntent(intent()));
}));
test("optional destructive recovery gate requires valid proof; ordinary app does not mount it globally", async () => withRecoveryStorage(async f => {
  process.env.NODE_ENV = "production";
  const app = express().use(recoveryAccessGate).use((_req, res) => { res.status(200).end(); });
  const server = app.listen(0); await once(server, "listening");
  const address = server.address(); assert.ok(address && typeof address !== "string");
  const url = `http://127.0.0.1:${address.port}`;
  try {
    for (const [method, path] of [["GET", "/api/healthz"], ["GET", "/__clerk/v1/client"],
      ["POST", "/api/billing/webhook"], ["GET", "/api/documents/x"], ["POST", "/api/documents/upload"]]) {
      const response = await fetch(`${url}${path}`, { method });
      assert.equal(response.status, 503);
      assert.equal(response.headers.get("cache-control"), "no-store");
    }
    const epoch = randomUUID();
    await writeRecoveryControl({ state: "locked", epoch, lockedAt: new Date(0).toISOString(), approvalRef: "synthetic" }, 0);
    assert.equal((await fetch(url)).status, 503);
    const report = { version: 1, state: "verified_not_open", epoch, targetFingerprint: runtimeTargetFingerprint(),
      ledgerSha256: digest([]), verifiedIntents: 0, verifiedAt: new Date().toISOString(), approvalRef: "synthetic" };
    const reportSha256 = await saveRecoveryReport(report);
    await writeRecoveryControl({ state: "open", epoch, reportSha256, approvalRef: "synthetic" }, await recoveryControlGeneration());
    assert.equal((await fetch(url)).status, 200);
    await assert.rejects(() => writeRecoveryControl({ state: "locked", epoch, lockedAt: new Date(0).toISOString(), approvalRef: "stale operator" }, 1));
    f.setUnavailable(true);
    assert.equal((await fetch(url)).status, 503);
    f.setUnavailable(false);
    f.blobs.delete(`synthetic-ledger/recovery/reports/${reportSha256}.json`);
    assert.equal((await fetch(url)).status, 503, "A fabricated/missing proof cannot open the service");
  } finally { await new Promise<void>(resolve => server.close(() => resolve())); }
}));
