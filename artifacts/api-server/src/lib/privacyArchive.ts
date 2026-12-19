import type { ServerResponse } from "node:http";
import type { Readable } from "node:stream";
import { pack } from "tar-stream";
import { createGzip } from "node:zlib";
import { pipeline } from "node:stream/promises";

export type ArchiveDocument = { name: string; size: number; read: () => Readable };
export async function streamPrivateArchive(json: string, files: ArchiveDocument[], res: ServerResponse) {
  for (const file of files) {
    if (!/^documents\/[0-9a-f-]{36}\.(pdf|jpg|png|webp)$/.test(file.name) ||
        !Number.isSafeInteger(file.size) || file.size < 0 || file.size > 10 * 1024 * 1024) {
      throw new Error("Unsafe archive entry.");
    }
  }
  const archive = pack();
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 120000);
  res.once("close", () => { if (!res.writableFinished) abort.abort(); });
  res.setHeader("Content-Type", "application/gzip");
  res.setHeader("Content-Disposition", 'attachment; filename="my-kiraydar-private-export.tar.gz"');
  res.setHeader("Cache-Control", "no-store, private");
  res.setHeader("X-Content-Type-Options", "nosniff");
  const output = pipeline(archive, createGzip(), res, { signal: abort.signal });
  void output.catch(() => {});
  try {
    await new Promise<void>((resolve, reject) => archive.entry({ name: "records.json", size: Buffer.byteLength(json), mode: 0o600 }, json, e => e ? reject(e) : resolve()));
    for (const file of files) {
      await pipeline(file.read(), archive.entry({ name: file.name, size: file.size, mode: 0o600 }), { signal: abort.signal });
    }
    archive.finalize();
    await output;
  } catch (error) {
    archive.destroy();
    res.destroy();
    throw error;
  } finally { clearTimeout(timer); }
}
