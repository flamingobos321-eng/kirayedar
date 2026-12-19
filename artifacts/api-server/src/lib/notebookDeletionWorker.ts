import { eq } from "drizzle-orm";
import { db, clientAccountsTable } from "@workspace/db";
import configuration from "../config/notebook-deletion.json";
import { runDueAccountDeletions, runDueScopedDeletions } from "./scheduledDeletionService";
import { logger } from "./logger";

/** Disabled means no timer, discovery, external call or record mutation. */
export function startNotebookDeletionWorker() {
  if (!configuration.automaticDeletionEnabled) return;
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      const [owner] = await db.select().from(clientAccountsTable).where(eq(clientAccountsTable.role, "owner")).limit(1);
      if (!owner) throw new Error("No authorised app owner.");
      const accounts = await runDueAccountDeletions(owner.id, true);
      const scopes = await runDueScopedDeletions(owner.id, true);
      logger.info({ accounts: accounts.outcomes, scopes: scopes.outcomes,
        discoveryBlocked: scopes.discoveryBlocked }, "Notebook cleanup pass");
    } catch {
      logger.warn("Notebook cleanup remains pending: check activation, recovery availability and exception status.");
    } finally { running = false; }
  };
  void tick();
  const timer = setInterval(() => void tick(), 60_000);
  timer.unref();
}
