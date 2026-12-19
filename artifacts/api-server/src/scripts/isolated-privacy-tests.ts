import { pool as admin } from "@workspace/db";
import { randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";

// Copy table definitions only. No customer data, files or recovery controls.
if (process.env.REPLIT_DEPLOYMENT === "1" || process.env.NODE_ENV === "production") {
  throw new Error("This synthetic test harness cannot run in production.");
}
if (!process.env.DATABASE_URL) throw new Error("Development database is required.");
const connection = new URL(process.env.DATABASE_URL);
const schema = `synthetic_privacy_${randomBytes(10).toString("hex")}`;
const exportEnv = { ...process.env, PGHOST: connection.hostname, PGPORT: connection.port || "5432",
  PGUSER: decodeURIComponent(connection.username), PGPASSWORD: decodeURIComponent(connection.password),
  PGDATABASE: connection.pathname.slice(1) };
try {
  const dump = spawnSync("pg_dump", ["--schema-only", "--schema=public", "--no-owner", "--no-privileges"], {
    env: exportEnv, encoding: "utf8", maxBuffer: 8 * 1024 * 1024,
  });
  if (dump.status !== 0) throw new Error("Development schema export failed; no data was copied.");
  const ddl = dump.stdout.replace(/^\\(?:un)?restrict .*$/gm, "")
    .replace(/\bpublic\./g, `"${schema}".`).replace(/\bSCHEMA public\b/g, `SCHEMA "${schema}"`);
  await admin.query(ddl);
  connection.searchParams.set("options", `-c search_path=${schema}`);
  const result = spawnSync("pnpm", ["--filter", "@workspace/scripts", "exec", "tsx", "--test", "--test-concurrency=1",
    "../artifacts/api-server/src/lib/deletionService.test.ts",
    "../artifacts/api-server/src/lib/tenantPrivacyService.test.ts",
    "../artifacts/api-server/src/lib/recoveryReplay.test.ts",
    "../artifacts/api-server/src/lib/recoveryScope.test.ts",
    "../artifacts/api-server/src/lib/scheduledDeletionService.test.ts"], {
    env: { ...process.env, DATABASE_URL: connection.href, NODE_ENV: "test" }, stdio: "inherit",
  });
  process.exitCode = result.status ?? 1;
} finally {
  if (/^synthetic_privacy_[a-f0-9]{20}$/.test(schema)) await admin.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
  await admin.end();
}
