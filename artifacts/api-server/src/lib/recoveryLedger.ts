import { managedStorage, storageLocation, assertPrivateDocumentPath } from "./managedStorage";
import { canonicalErasureIntent, canonicalIntents, digest, erasureIntentSchema, recoveryControlSchema, recoveryReportSchema, isDevelopmentPreview, type ErasureIntent, type RecoveryControl } from "./recoveryPolicy";

function root() {
  const dir = process.env.DELETION_LEDGER_DIR?.replace(/\/+$/, "");
  if (!dir) throw new Error("Independent deletion ledger is not configured; erasure is blocked.");
  const target = storageLocation(dir);
  const documents = process.env.PRIVATE_OBJECT_DIR;
  if (!documents || target.bucketName === storageLocation(documents).bucketName) {
    throw new Error("The deletion ledger must use a different bucket outside the document/database restore set.");
  }
  return dir;
}
function file(path: string) {
  const { bucketName, objectName } = storageLocation(path);
  return managedStorage.bucket(bucketName).file(objectName);
}
function missing(error: unknown) { return typeof error === "object" && error !== null && "code" in error && error.code === 404; }
function documentKey(path: string) {
  const { bucketName, objectName } = storageLocation(path);
  return `${bucketName}/${objectName}`;
}
async function read(path: string) {
  const [bytes] = await file(path).download();
  return JSON.parse(bytes.toString("utf8")) as unknown;
}
async function immutable(path: string, value: unknown) {
  try {
    await file(path).save(JSON.stringify(value), {
      resumable: false, preconditionOpts: { ifGenerationMatch: 0 },
      metadata: { contentType: "application/json", cacheControl: "no-store" },
    });
  } catch (error) {
    if (!(typeof error === "object" && error !== null && "code" in error && error.code === 412)) throw error;
    if (JSON.stringify(await read(path)) !== JSON.stringify(value)) throw new Error("Conflicting erasure journal record; administrator recovery required.");
  }
}
/** Write ahead of ALL external erasure. Intents survive DB rollback and retries. */
export async function recordErasureIntent(input: ErasureIntent) {
  const intent = canonicalErasureIntent(input);
  intent.objectPaths.forEach(assertPrivateDocumentPath);
  await immutable(`${root()}/accounts/${intent.requestId}.json`, intent);
  if (intent.kind === "erase_account") await immutable(`${root()}/subjects/${digest(intent.accountId)}.json`, { version: 1, requestId: intent.requestId });
  if (intent.kind === "erase_tenant") await immutable(`${root()}/tenants/${digest(intent.tenantId)}.json`, { version: 1, requestId: intent.requestId });
  // Tiny per-file tombstones allow constant-time denial of resurrected objects.
  for (const path of intent.objectPaths) {
    await immutable(`${root()}/files/${digest(documentKey(path))}.json`, { version: 1, objectPath: documentKey(path) });
  }
}
export async function assertDocumentNotErased(path: string) {
  if (!process.env.DELETION_LEDGER_DIR && isDevelopmentPreview()) return;
  let tombstone: unknown;
  try { tombstone = await read(`${root()}/files/${digest(documentKey(path))}.json`); }
  catch (error) { if (missing(error)) return; throw error; }
  // Malformed entries are NOT treated as absence.
  if (tombstone !== undefined) throw new Error("Document was erased or its replay protection requires review.");
}
export async function assertAccountNotErased(accountId: string) {
  if (!process.env.DELETION_LEDGER_DIR && isDevelopmentPreview()) return;
  try { await read(`${root()}/subjects/${digest(accountId)}.json`); }
  catch (error) { if (missing(error)) return; throw error; }
  throw new Error("Erased account cannot be reopened.");
}
export async function tenantHasErasureIntent(tenantId: string) {
  if (!process.env.DELETION_LEDGER_DIR && isDevelopmentPreview()) return false;
  try { await read(`${root()}/tenants/${digest(tenantId)}.json`); return true; }
  catch (error) { if (missing(error)) return false; throw error; }
}
export async function tenantIsErased(tenantId: string) {
  if (!process.env.DELETION_LEDGER_DIR && isDevelopmentPreview()) return false;
  try { await read(`${root()}/tenant-completions/${digest(tenantId)}.json`); return true; }
  catch (error) { if (missing(error)) return false; throw error; }
}
export async function readErasureIntent(requestId: string) {
  try { return erasureIntentSchema.parse(await read(`${root()}/accounts/${requestId}.json`)); }
  catch (error) { if (missing(error)) return undefined; throw error; }
}
export async function completeTenantErasure(intent: ErasureIntent) {
  if (intent.kind !== "erase_tenant") return;
  await verifyIntentProtection(intent);
  await immutable(`${root()}/tenant-completions/${digest(intent.tenantId)}.json`, { version: 1, requestId: intent.requestId });
}
export async function verifyIntentProtection(intent: ErasureIntent) {
  const expected = canonicalErasureIntent(intent);
  if (JSON.stringify(erasureIntentSchema.parse(await read(`${root()}/accounts/${intent.requestId}.json`))) !== JSON.stringify(expected)) {
    throw new Error("Erasure authorisation is missing or inconsistent.");
  }
  if (intent.kind === "erase_account" && JSON.stringify(await read(`${root()}/subjects/${digest(intent.accountId)}.json`)) !==
      JSON.stringify({ version: 1, requestId: intent.requestId })) throw new Error("Account tombstone missing.");
  if (intent.kind === "erase_tenant" && JSON.stringify(await read(`${root()}/tenants/${digest(intent.tenantId)}.json`)) !==
      JSON.stringify({ version: 1, requestId: intent.requestId })) throw new Error("Tenant tombstone missing.");
  for (const path of intent.objectPaths) {
    await verifyDocumentTombstone(path);
  }
}
export async function verifyDocumentTombstone(path: string) {
  if (JSON.stringify(await read(`${root()}/files/${digest(documentKey(path))}.json`)) !==
      JSON.stringify({ version: 1, objectPath: documentKey(path) })) throw new Error("File tombstone missing.");
}
export function runtimeTargetFingerprint() {
  if (!process.env.DATABASE_URL) throw new Error("Database connection missing.");
  const url = new URL(process.env.DATABASE_URL);
  return digest({ host: url.hostname, database: url.pathname, port: url.port });
}
export async function readErasureIntents() {
  const { bucketName, objectName } = storageLocation(`${root()}/accounts/entry`);
  const prefix = objectName.slice(0, -"entry".length);
  const [files] = await managedStorage.bucket(bucketName).getFiles({ prefix });
  const entries: ErasureIntent[] = [];
  for (const entry of files) {
    if (!entry.name.endsWith(".json")) throw new Error("Unexpected erasure journal object.");
    const [bytes] = await entry.download();
    const intent = erasureIntentSchema.parse(JSON.parse(bytes.toString("utf8")));
    if (entry.name !== `${prefix}${intent.requestId}.json`) throw new Error("Erasure journal key mismatch.");
    intent.objectPaths.forEach(assertPrivateDocumentPath);
    entries.push(intent);
  }
  return canonicalIntents(entries);
}
const controlPath = () => `${root()}/control.json`;
export async function readRecoveryControl() {
  return recoveryControlSchema.parse(await read(controlPath()));
}
export async function assertRecoveryCleared() {
  const control = await readRecoveryControl();
  if (control.state !== "open") throw new Error("Recovery is locked.");
  const raw = await read(`${root()}/reports/${control.reportSha256}.json`);
  const report = recoveryReportSchema.parse(raw);
  if (digest(raw) !== control.reportSha256 || report.epoch !== control.epoch ||
      report.targetFingerprint !== runtimeTargetFingerprint()) {
    throw new Error("Recovery clearance proof missing or for a different database.");
  }
}
/** CAS prevents two operators overwriting each other's recovery state. */
export async function writeRecoveryControl(control: RecoveryControl, generation: number | string) {
  await file(controlPath()).save(JSON.stringify(recoveryControlSchema.parse(control)), {
    resumable: false, preconditionOpts: { ifGenerationMatch: Number(generation) },
    metadata: { contentType: "application/json", cacheControl: "no-store" },
  });
}
export async function recoveryControlGeneration() {
  const [metadata] = await file(controlPath()).getMetadata();
  if (!metadata.generation) throw new Error("Recovery control generation unavailable.");
  return metadata.generation;
}
export async function saveRecoveryReport(report: unknown) {
  const validated = recoveryReportSchema.parse(report);
  const sha256 = digest(validated);
  await immutable(`${root()}/reports/${sha256}.json`, validated);
  return sha256;
}
