import { pool } from "@workspace/db";
import { runDueAccountDeletions, runDueScopedDeletions } from "../lib/scheduledDeletionService";

const actor = process.argv.find(a => a.startsWith("--owner="))?.slice("--owner=".length);
if (!actor) throw new Error("Supply --owner=<app-owner-id>. Default mode is dry-run; --execute requires approved activation.");
try {
  const execute = process.argv.includes("--execute");
  console.log(JSON.stringify({
    accounts: await runDueAccountDeletions(actor, execute),
    scopedRecords: await runDueScopedDeletions(actor, execute),
  }, null, 2));
} finally { await pool.end(); }
