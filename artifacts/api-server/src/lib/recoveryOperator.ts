import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { managedStorage, storageLocation } from "./managedStorage";
import {
  readRecoveryControl, readErasureIntents, assertRecoveryCleared,
  recoveryControlGeneration, writeRecoveryControl,
  runtimeTargetFingerprint,
} from "./recoveryLedger";
import { digest } from "./recoveryPolicy";

export type RecoveryReadAction = "status" | "inspect" | "digest";

/** No cookies, query parameters, development access, or implicit shared credentials. */
export function operatorAuthorized(authorization: string | undefined, env: NodeJS.ProcessEnv) {
  if (env.REPLIT_DEPLOYMENT !== "1" || env.NODE_ENV !== "production") return false;
  const expected = env.RECOVERY_OPERATOR_TOKEN;
  if (!expected || expected.length < 32 || expected.length > 512) return false;
  if (!authorization?.startsWith("Bearer ")) return false;
  const presented = authorization.slice("Bearer ".length);
  if (presented.length < 32 || presented.length > 512) return false;
  const hash = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(hash(expected), hash(presented));
}

export async function operatorStatus() {
  const blockers: string[] = [];
  const explicitlyLocked = process.env.RECOVERY_LOCKED === "true";
  if (explicitlyLocked) blockers.push("EXPLICIT_RECOVERY_LOCK");
  let controlState: "locked" | "open" | "unavailable" = "unavailable";
  let intentCount: number | null = null;
  try { controlState = (await readRecoveryControl()).state; }
  catch { blockers.push("RECOVERY_CONTROL_UNAVAILABLE"); }
  try { intentCount = (await readErasureIntents()).length; }
  catch { blockers.push("ERASURE_LEDGER_UNAVAILABLE"); }
  if (controlState === "locked") blockers.push("RECOVERY_CONTROL_LOCKED");
  if (controlState === "open") {
    try { await assertRecoveryCleared(); }
    catch { blockers.push("RUNTIME_BOUND_CLEARANCE_INVALID"); }
  }
  return {
    scope: "configured_runtime_only", targetFingerprint: runtimeTargetFingerprint(),
    explicitlyLocked, controlState, intentCount, blockers,
    customerAccessAllowed: blockers.length === 0,
    historicalCoverageEstablishedByThisCommand: false,
    clearanceGrantedByThisCommand: false,
    note: "Empty tables or an empty ledger are not evidence of historical backup coverage.",
  };
}

export async function operatorInspect() {
  const path = process.env.PRIVATE_OBJECT_DIR;
  if (!path) throw new Error("Document storage is not configured.");
  const { bucketName } = storageLocation(path);
  const bucket = managedStorage.bucket(bucketName);
  let metadata;
  try { [metadata] = await bucket.getMetadata(); }
  catch (error) {
    return { inspectedAt: new Date().toISOString(), scope: "configured_runtime_document_bucket",
      targetFingerprint: runtimeTargetFingerprint(), metadataVerified: false,
      errorStatus: typeof error === "object" && error !== null && "code" in error && typeof error.code === "number" ? error.code : null,
      versioningEnabled: null, softDeletePolicy: null, lifecycle: null, retentionPolicy: null,
      encryptionVerified: false, accessVerified: false, backupExpiryVerified: false,
      processorDeletionVerified: false };
  }
  let access: unknown = { verified: false };
  try {
    const [policy] = await bucket.iam.getPolicy();
    access = { verified: true, roles: policy.bindings?.map(b => b.role),
      publicBinding: policy.bindings?.some(b => b.members?.some(v => v === "allUsers" || v === "allAuthenticatedUsers")) ?? false };
  } catch { /* Lack of permission is not evidence of a private policy. */ }
  return { inspectedAt: new Date().toISOString(),
    scope: "configured_runtime_document_bucket", targetFingerprint: runtimeTargetFingerprint(),
    metadataVerified: true, versioningEnabled: metadata.versioning?.enabled ?? false,
    softDeletePolicy: metadata.softDeletePolicy ?? null, lifecycle: metadata.lifecycle ?? null,
    retentionPolicy: metadata.retentionPolicy ?? null,
    uniformBucketLevelAccess: metadata.iamConfiguration?.uniformBucketLevelAccess?.enabled ?? null,
    publicAccessPrevention: metadata.iamConfiguration?.publicAccessPrevention ?? null,
    customerManagedEncryptionConfigured: Boolean(metadata.encryption?.defaultKmsKeyName),
    access, backupExpiryVerified: false, processorDeletionVerified: false };
}

export async function operatorDigest() {
  return { ledgerSha256: digest(await readErasureIntents()),
    targetFingerprint: runtimeTargetFingerprint(),
    note: "Witness this digest independently before restoring; never use a restored backup as the authority." };
}

export async function runRecoveryRead(action: RecoveryReadAction) {
  if (action === "status") return operatorStatus();
  if (action === "inspect") return operatorInspect();
  return operatorDigest();
}

// The only mutation available over HTTP is the fail-closed initial lock.
// Neither replay, verification nor opening customer access can occur here.
export async function initializeLockedRecovery(target: string, approvalRef: string) {
  if (process.env.RECOVERY_LOCKED !== "true" || target !== runtimeTargetFingerprint()) {
    throw new Error("Explicit recovery lock and matching production target are required.");
  }
  let exists = false;
  try { await recoveryControlGeneration(); exists = true; }
  catch (error) {
    if (!(typeof error === "object" && error !== null && "code" in error && error.code === 404)) throw error;
  }
  if (exists) throw new Error("Existing control requires separate operator review.");

  // Write an independent audit intent *before* the state transition. A failure
  // to audit leaves the recovery control missing and customers restricted.
  const ledgerDir = process.env.DELETION_LEDGER_DIR?.replace(/\/+$/, "");
  if (!ledgerDir || !process.env.PRIVATE_OBJECT_DIR ||
      storageLocation(ledgerDir).bucketName === storageLocation(process.env.PRIVATE_OBJECT_DIR).bucketName) {
    throw new Error("Independent operator audit storage is unavailable.");
  }
  const audit = managedStorage.bucket(storageLocation(ledgerDir).bucketName)
    .file(`${storageLocation(ledgerDir).objectName}/operator-audit/${randomUUID()}.json`);
  await audit.save(JSON.stringify({
    version: 1, action: "initialize-locked", targetFingerprint: target,
    approvalRef, recordedAt: new Date().toISOString(),
  }), {
    resumable: false, preconditionOpts: { ifGenerationMatch: 0 },
    metadata: { contentType: "application/json", cacheControl: "no-store" },
  });
  const control = { state: "locked" as const, epoch: randomUUID(),
    lockedAt: new Date().toISOString(), approvalRef };
  await writeRecoveryControl(control, 0);
  return { state: "locked", targetFingerprint: target, lockedAt: control.lockedAt,
    note: "Control initialized locked. This is not recovery verification or clearance." };
}
