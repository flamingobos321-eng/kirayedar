import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { canonicalIntents, digest, rehearseRecovery, isDevelopmentPreview, type RecoveryAdapter, type RecoveryControl, type ErasureIntent } from "./recoveryPolicy";

const intent: ErasureIntent = { version: 1, kind: "erase_account", requestId: randomUUID(),
  accountId: "synthetic-recovery", authorisedAt: new Date(0).toISOString(), objectPaths: ["/synthetic/private/kyc/example"] };
test("published runtime cannot bypass recovery by missing or development NODE_ENV", () => {
  const nodeEnv = process.env.NODE_ENV, published = process.env.REPLIT_DEPLOYMENT;
  try {
    process.env.REPLIT_DEPLOYMENT = "1";
    delete process.env.NODE_ENV;
    assert.equal(isDevelopmentPreview(), false);
    process.env.NODE_ENV = "development";
    assert.equal(isDevelopmentPreview(), false);
    delete process.env.REPLIT_DEPLOYMENT;
    assert.equal(isDevelopmentPreview(), true);
  } finally {
    if (nodeEnv === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = nodeEnv;
    if (published === undefined) delete process.env.REPLIT_DEPLOYMENT; else process.env.REPLIT_DEPLOYMENT = published;
  }
});
function fixture() {
  let control: RecoveryControl = { state: "locked", epoch: randomUUID(), lockedAt: new Date(0).toISOString(), approvalRef: "synthetic approval" };
  let entries = [intent];
  const replayed: string[] = [];
  const adapter: RecoveryAdapter = { readControl: async () => control, readIntents: async () => entries,
    replay: async e => { replayed.push(e.accountId); }, verify: async () => {} };
  return { adapter, replayed, checksum: digest(canonicalIntents(entries)), setControl: (c: RecoveryControl) => { control = c; },
    setEntries: (e: ErasureIntent[]) => { entries = e; } };
}
test("recovery rejects open or undrained service before any replay", async () => {
  const f = fixture();
  f.setControl({ state: "open", epoch: randomUUID(), reportSha256: "a".repeat(64), approvalRef: "synthetic" });
  await assert.rejects(() => rehearseRecovery(f.adapter, f.checksum), /locked/);
  f.setControl({ state: "locked", epoch: randomUUID(), lockedAt: new Date().toISOString(), approvalRef: "synthetic" });
  await assert.rejects(() => rehearseRecovery(f.adapter, f.checksum), /drained/);
  assert.deepEqual(f.replayed, []);
});
test("truncated, duplicated or malformed erasure journals cannot clear recovery", async () => {
  const f = fixture();
  f.setEntries([]);
  await assert.rejects(() => rehearseRecovery(f.adapter, f.checksum), /digest/);
  f.setEntries([intent, intent]);
  await assert.rejects(() => rehearseRecovery(f.adapter, f.checksum), /Duplicate/);
  f.setEntries([{ ...intent, requestId: "invalid" }]);
  await assert.rejects(() => rehearseRecovery(f.adapter, f.checksum));
  assert.deepEqual(f.replayed, []);
});
test("storage or access-proof failure leaves recovery locked", async () => {
  const f = fixture();
  f.adapter.verify = async () => { throw new Error("Expired copy still recoverable"); };
  await assert.rejects(() => rehearseRecovery(f.adapter, f.checksum), /recoverable/);
  assert.equal((await f.adapter.readControl()).state, "locked");
});
test("changed journal or epoch during replay prevents clearance", async () => {
  const f = fixture();
  f.adapter.verify = async () => f.setEntries([]);
  await assert.rejects(() => rehearseRecovery(f.adapter, f.checksum), /changed/);
  const g = fixture();
  g.adapter.verify = async () => g.setControl({ state: "locked", epoch: randomUUID(), lockedAt: new Date(0).toISOString(), approvalRef: "another operator" });
  await assert.rejects(() => rehearseRecovery(g.adapter, g.checksum), /changed/);
});
test("successful replay produces proof but never automatically opens access", async () => {
  const f = fixture();
  const proof = await rehearseRecovery(f.adapter, f.checksum);
  assert.equal(proof.state, "verified_not_open");
  assert.equal(proof.verifiedIntents, 1);
  assert.equal((await f.adapter.readControl()).state, "locked");
});
