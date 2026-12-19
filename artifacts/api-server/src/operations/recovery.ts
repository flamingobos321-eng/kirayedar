/**
 * Restricted operator CLI, never mounted as an HTTP endpoint.
 * No production configuration or records are changed by importing this file.
 */
import { randomUUID } from "node:crypto";
import { readRecoveryControl, readErasureIntents, recoveryControlGeneration, writeRecoveryControl, saveRecoveryReport, runtimeTargetFingerprint as targetFingerprint } from "../lib/recoveryLedger";
import { rehearseRecovery } from "../lib/recoveryPolicy";
import { operatorStatus, operatorInspect, operatorDigest } from "../lib/recoveryOperator";
import { replayAccountErasure, verifyAccountErasure } from "../lib/recoveryReplay";
import { db, deletionRequestsTable, pool } from "@workspace/db";
import { eq } from "drizzle-orm";

const [action = "inspect", ...args] = process.argv.slice(2);
const option = (name: string) => args.find(a => a.startsWith(`--${name}=`))?.slice(name.length + 3);
function approve() {
  const approvalRef = option("approval");
  if (!approvalRef || option("target") !== targetFingerprint()) {
    throw new Error("Explicit owner approval reference and matching --target fingerprint are required.");
  }
  return approvalRef;
}
async function main() {
  if (action === "status") return operatorStatus();
  if (action === "inspect") return operatorInspect();
  if (action === "digest") return operatorDigest();
  const approvalRef = approve();
  if (action === "lock") {
    let generation: string | number;
    try { generation = await recoveryControlGeneration(); }
    catch (e) {
      if (!(typeof e === "object" && e !== null && "code" in e && e.code === 404)) throw e;
      generation = 0;
    }
    const control = { state: "locked" as const, epoch: randomUUID(), lockedAt: new Date().toISOString(), approvalRef };
    await writeRecoveryControl(control, generation);
    return control;
  }
  if (action === "replay" || action === "verify" || action === "open") {
    const legacy = await db.select({ id: deletionRequestsTable.id }).from(deletionRequestsTable).where(eq(deletionRequestsTable.status, "completed"));
    const journal = await readErasureIntents();
    if (legacy.some(c => !journal.some(i => i.requestId === c.id))) {
      throw new Error("Historical completed erasures are missing from the independent ledger. Verify legacy backup expiry/coverage before proceeding.");
    }
    const generation = await recoveryControlGeneration();
    const adapter = { readControl: readRecoveryControl, readIntents: readErasureIntents,
      replay: action === "replay" ? replayAccountErasure : async () => {}, verify: verifyAccountErasure };
    const report = { ...await rehearseRecovery(adapter, option("ledger") ?? ""),
      targetFingerprint: targetFingerprint(), approvalRef };
    const reportSha256 = await saveRecoveryReport(report);
    if (action === "open") {
      if (option("confirm") !== "open-after-reviewed-recovery") throw new Error("Explicit open confirmation required; recovery stays locked.");
      // CAS plus fresh verification; this is an operator-approved transition,
      // never an automatic side effect of a replay or a restore.
      await writeRecoveryControl({ state: "open", epoch: report.epoch, reportSha256, approvalRef }, generation);
    }
    return { ...report, reportSha256, state: action === "open" ? "open" : report.state };
  }
  throw new Error("Use status, inspect, digest, lock, replay, verify or open.");
}
main().then(result => process.stdout.write(`${JSON.stringify(result, null, 2)}\n`))
  .catch(() => { process.stderr.write("Recovery command failed; no clearance is granted. Check configuration, approvals, ledger integrity, protected records and storage residue.\n"); process.exitCode = 1; })
  .finally(() => pool.end());
