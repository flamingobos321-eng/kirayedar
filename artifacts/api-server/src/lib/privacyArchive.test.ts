import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { Readable } from "node:stream";
import { gunzipSync } from "node:zlib";
import { extract } from "tar-stream";
import { streamPrivateArchive } from "./privacyArchive";

test("private archive contains complete JSON and exact document bytes, with no-cache headers", async () => {
  const bytes = Buffer.from("%PDF-1.4\nSynthetic identity document for testing only\n");
  let finished: Promise<void> | undefined;
  const server = createServer((_req, res) => {
    finished = streamPrivateArchive('{"synthetic":true}', [{
      name: "documents/10000000-0000-4000-8000-000000000001.pdf", size: bytes.length, read: () => Readable.from(bytes),
    }], res);
    void finished.catch(() => {});
  });
  server.listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  try {
    const address = server.address();
    assert.ok(address && typeof address === "object");
    const response = await fetch(`http://127.0.0.1:${address.port}`);
    assert.equal(response.headers.get("content-type"), "application/gzip");
    assert.match(response.headers.get("cache-control") ?? "", /no-store/);
    const data = gunzipSync(Buffer.from(await response.arrayBuffer()));
    await finished;
    const entries = new Map<string, Buffer>();
    const archive = extract();
    archive.on("entry", (header, stream, next) => {
      const chunks: Buffer[] = [];
      stream.on("data", chunk => { assert.ok(Buffer.isBuffer(chunk)); chunks.push(chunk); });
      stream.on("end", () => { entries.set(header.name, Buffer.concat(chunks)); next(); });
      stream.resume();
    });
    const done = new Promise<void>((resolve, reject) => { archive.on("finish", resolve); archive.on("error", reject); });
    archive.end(data);
    await done;
    assert.deepEqual(JSON.parse(entries.get("records.json")!.toString()), { synthetic: true });
    assert.deepEqual(entries.get("documents/10000000-0000-4000-8000-000000000001.pdf"), bytes);
    assert.equal(entries.size, 2);
  } finally { await new Promise<void>(resolve => server.close(() => resolve())); }
});

test("archive rejects traversal filenames and oversized document entries before reading", async () => {
  const fakeResponse = {} as Parameters<typeof streamPrivateArchive>[2];
  for (const file of [{ name: "../escape.pdf", size: 1 }, { name: "documents/10000000-0000-4000-8000-000000000001.pdf", size: 10485761 }]) {
    await assert.rejects(() => streamPrivateArchive("{}", [{ ...file, read: () => { throw Error("Must not read"); } }], fakeResponse), /Unsafe archive entry/);
  }
});
