import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";
import { managedStorage, storageLocation, assertPrivateDocumentPath } from "../lib/managedStorage";

if (process.env.REPLIT_DEPLOYMENT === "1" || process.env.NODE_ENV === "production") {
  throw new Error("Synthetic storage probe is development-only.");
}
const root = process.env.PRIVATE_OBJECT_DIR;
if (!root) throw new Error("Development private App Storage configuration is required.");
// Keep the existing legacy storage namespace; never move customer files.
const path = `${root.replace(/\/$/, "")}/kyc/synthetic-recovery-${randomUUID()}/probe.txt`;
assertPrivateDocumentPath(path);
const { bucketName, objectName } = storageLocation(path);
assert.match(objectName, /\/synthetic-recovery-[0-9a-f-]+\/probe\.txt$/);
const file = managedStorage.bucket(bucketName).file(objectName);
const data = Buffer.from("SYNTHETIC NOTEBOOK RECOVERY PROBE — NO PERSONAL DATA");
const evidence = { provider: "Replit App Storage / GCS", at: new Date().toISOString(),
  bucketFingerprint: createHash("sha256").update(bucketName).digest("hex"),
  uploadAndRead: false, deletedObjectAbsent: false, simulatedResurrection: false, cleanupConfirmed: false,
  actualProviderBackupRestoreTested: false, hiddenCopyExpiryVerified: false };
try {
  await file.save(data, { resumable: false, preconditionOpts: { ifGenerationMatch: 0 },
    metadata: { contentType: "text/plain", metadata: { synthetic: "true" } } });
  assert.deepEqual((await file.download())[0], data);
  evidence.uploadAndRead = true;
  await file.delete({ ignoreNotFound: true });
  assert.equal((await file.exists())[0], false);
  evidence.deletedObjectAbsent = true;
  // Simulated restore only: never label an upload as provider undelete/PITR.
  await file.save(data, { resumable: false, preconditionOpts: { ifGenerationMatch: 0 } });
  assert.deepEqual((await file.download())[0], data);
  evidence.simulatedResurrection = true;
} finally {
  await file.delete({ ignoreNotFound: true });
  evidence.cleanupConfirmed = !(await file.exists())[0];
  console.log(JSON.stringify(evidence, null, 2));
  assert.equal(evidence.cleanupConfirmed, true);
}
