import { Readable } from "node:stream";
import { managedStorage as storage, storageSidecar as sidecar, storageLocation as location, assertPrivateDocumentPath } from "./managedStorage";
import { assertDocumentNotErased, verifyDocumentTombstone } from "./recoveryLedger";

export async function privateUrl(objectPath: string, method: "GET" | "PUT", ttlSec = 300) {
  await assertDocumentNotErased(objectPath);
  const guard = (await import("./documentPrivacyGuard")).assertDocumentOrdinaryAccess;
  const action = method === "GET" ? "signed_read" : "signed_upload";
  await guard(objectPath, action);
  const url = await issuePrivateUrl(objectPath, method, ttlSec);
  // Signing may be delayed. Never return a newly minted link after a freeze
  // or tombstone appeared while the signer was in flight.
  await assertDocumentNotErased(objectPath);
  await guard(objectPath, action);
  return url;
}
/** Only purpose-authorised owner routes may call this; tombstones still apply. */
export async function privateReviewUrl(objectPath: string) {
  return issuePrivateUrl(objectPath, "GET", 120);
}
async function issuePrivateUrl(objectPath: string, method: "GET" | "PUT", ttlSec: number) {
  assertPrivateDocumentPath(objectPath);
  await assertDocumentNotErased(objectPath);
  const response = await fetch(`${sidecar}/object-storage/signed-object-url`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ bucket_name: location(objectPath).bucketName, object_name: location(objectPath).objectName, method, expires_at: new Date(Date.now() + ttlSec * 1000).toISOString() }),
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new Error("Private file URL could not be issued.");
  const result = await response.json() as { signed_url: string };
  return result.signed_url;
}

export async function privateFileMetadata(path: string) {
  assertPrivateDocumentPath(path);
  await assertDocumentNotErased(path);
  await (await import("./documentPrivacyGuard")).assertDocumentOrdinaryAccess(path, "metadata");
  const { bucketName, objectName } = location(path);
  const [metadata] = await storage.bucket(bucketName).file(objectName).getMetadata();
  return metadata;
}

export function privateFileStream(path: string) {
  assertPrivateDocumentPath(path);
  const { bucketName, objectName } = location(path);
  return Readable.from((async function* () {
    await assertDocumentNotErased(path);
    await (await import("./documentPrivacyGuard")).assertDocumentOrdinaryAccess(path, "stream_export");
    yield* storage.bucket(bucketName).file(objectName).createReadStream();
  })());
}

/** Metadata is retained until deletion succeeds so failed cleanup can be retried. */
export async function deletePrivateFile(path: string) {
  assertPrivateDocumentPath(path);
  await verifyDocumentTombstone(path);
  const { bucketName, objectName } = location(path);
  const bucket = storage.bucket(bucketName);
  // The caller must persist an erasure intent before invoking this primitive.
  // Removing only the live object can leave downloadable historical generations.
  await bucket.file(objectName).delete({ ignoreNotFound: true });
  const [versions] = await bucket.getFiles({ prefix: objectName, versions: true });
  for (const version of versions.filter(v => v.name === objectName)) {
    await version.delete({ ignoreNotFound: true });
  }
  const [remaining] = await bucket.getFiles({ prefix: objectName, versions: true });
  if (remaining.some(v => v.name === objectName)) throw new Error("Private object generations remain; erasure is incomplete.");
}

/** Recovery proof distinguishes inaccessible soft-deleted copies from live versions. */
export async function privateDeletionResidue(path: string) {
  assertPrivateDocumentPath(path);
  const { bucketName, objectName } = location(path);
  const bucket = storage.bucket(bucketName);
  const [live] = await bucket.getFiles({ prefix: objectName, versions: true });
  const [metadata] = await bucket.getMetadata();
  let softDeleted: number | null = null;
  try {
    const [soft] = await bucket.getFiles({ prefix: objectName, softDeleted: true });
    softDeleted = soft.filter(v => v.name === objectName).length;
  } catch { /* Unknown is not proof of expiry; recovery verification must fail. */ }
  return { liveGenerations: live.filter(v => v.name === objectName).length, softDeleted,
    softDeleteSeconds: metadata.softDeletePolicy?.retentionDurationSeconds ?? null };
}
