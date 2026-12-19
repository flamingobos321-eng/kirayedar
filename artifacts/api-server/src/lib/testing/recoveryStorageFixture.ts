import { managedStorage } from "../managedStorage";

/** No cloud requests: small GCS API double, preserving generation preconditions. */
export async function withRecoveryStorage<T>(run: (f: {
  versions: Map<string, number[]>; blobs: Map<string, Buffer>;
  setUnavailable: (v: boolean) => void; setSoftCopies: (n: number) => void;
}) => Promise<T>): Promise<T> {
  const original = managedStorage.bucket;
  const env = Object.fromEntries(["PRIVATE_OBJECT_DIR", "DELETION_LEDGER_DIR", "NODE_ENV", "RECOVERY_LOCKED", "DATABASE_URL"].map(k => [k, process.env[k]]));
  process.env.PRIVATE_OBJECT_DIR = "/synthetic-documents/private";
  process.env.DELETION_LEDGER_DIR = "/synthetic-ledger/recovery";
  process.env.DATABASE_URL ??= "postgresql://synthetic.invalid/synthetic";
  delete process.env.RECOVERY_LOCKED;
  const blobs = new Map<string, Buffer>();
  const versions = new Map<string, number[]>();
  const generations = new Map<string, number>();
  let unavailable = false, softCopies = 0;
  function file(bucket: string, name: string, version?: number) {
    const key = `${bucket}/${name}`;
    const check = () => { if (unavailable) throw { code: 503 }; };
    return { name,
      download: async () => { check(); if (!blobs.has(key)) throw { code: 404 }; return [blobs.get(key)!]; },
      save: async (data: string, options: { preconditionOpts?: { ifGenerationMatch: number } }) => {
        check();
        if (options.preconditionOpts?.ifGenerationMatch !== (generations.get(key) ?? 0)) throw { code: 412 };
        blobs.set(key, Buffer.from(data)); generations.set(key, (generations.get(key) ?? 0) + 1);
      },
      getMetadata: async () => { check(); if (!blobs.has(key)) throw { code: 404 }; return [{ generation: String(generations.get(key)) }]; },
      delete: async () => {
        check(); const present = versions.get(key) ?? [];
        versions.set(key, version === undefined ? present.slice(0, -1) : present.filter(v => v !== version));
      },
    };
  }
  managedStorage.bucket = ((bucket: string) => ({
    file: (name: string) => file(bucket, name),
    getMetadata: async () => [{ softDeletePolicy: { retentionDurationSeconds: "604800" } }],
    getFiles: async (options: { prefix: string; versions?: boolean; softDeleted?: boolean }) => {
      if (unavailable) throw { code: 503 };
      if (options.softDeleted) return [Array.from({ length: softCopies }, () => ({ name: options.prefix }))];
      if (options.versions) return [[...versions.entries()].filter(([k]) => k.startsWith(`${bucket}/${options.prefix}`))
        .flatMap(([k, vs]) => vs.map(v => file(bucket, k.slice(bucket.length + 1), v)))];
      return [[...blobs.keys()].filter(k => k.startsWith(`${bucket}/${options.prefix}`)).map(k => file(bucket, k.slice(bucket.length + 1)))];
    },
  })) as unknown as typeof managedStorage.bucket;
  try { return await run({ blobs, versions, setUnavailable: v => { unavailable = v; }, setSoftCopies: n => { softCopies = n; } }); }
  finally {
    managedStorage.bucket = original;
    for (const [k, value] of Object.entries(env)) { if (value === undefined) delete process.env[k]; else process.env[k] = value; }
  }
}
