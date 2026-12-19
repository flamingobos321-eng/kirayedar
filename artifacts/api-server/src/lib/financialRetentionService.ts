import { and, count, eq, gt } from "drizzle-orm";
import { db, managementRecordsTable, tenantsTable, billingReceiptsTable, billingAccountsTable, retentionAuditTable } from "@workspace/db";
import { emptyFinancialCounts, type FinancialCounts } from "./financialRetentionConfig";

type Executor = Pick<typeof db, "select" | "insert">;
export async function financialInventory(executor: Executor, accountId: string, requestId: string): Promise<FinancialCounts> {
  const result = emptyFinancialCounts();
  const grouped = await executor.select({ kind: managementRecordsTable.kind, n: count() }).from(managementRecordsTable)
    .where(eq(managementRecordsTable.clientId, accountId)).groupBy(managementRecordsTable.kind);
  result.rent_payments = grouped.filter(r => ["payment", "payments"].includes(r.kind)).reduce((n, r) => n + r.n, 0);
  result.expenses = grouped.filter(r => ["expense", "expenses"].includes(r.kind)).reduce((n, r) => n + r.n, 0);
  const [deposits] = await executor.select({ n: count() }).from(tenantsTable)
    .where(and(eq(tenantsTable.clientId, accountId), gt(tenantsTable.deposit, 0)));
  result.security_deposits = deposits.n;
  const [receipts] = await executor.select({ n: count() }).from(billingReceiptsTable).where(eq(billingReceiptsTable.accountId, accountId));
  const [billing] = await executor.select().from(billingAccountsTable).where(eq(billingAccountsTable.accountId, accountId));
  // Receipts are payment evidence, not a claim that full provider tax invoices are stored.
  result.subscription_invoices = receipts.n;
  result.payment_transactions = Math.max(receipts.n, billing?.accessPaymentId ? 1 : 0);
  const [audits] = await executor.select({ n: count() }).from(retentionAuditTable)
    .where(and(eq(retentionAuditTable.requestId, requestId), eq(retentionAuditTable.financialContext, true)));
  result.financial_audit = audits.n;
  return result;
}
export async function appendRetentionAudit(executor: Pick<typeof db, "insert">, action: string, actorId: string,
  requestId: string | null = null, counts = emptyFinancialCounts()) {
  await executor.insert(retentionAuditTable).values({
    action, actorId, requestId, financialContext: Object.values(counts).some(n => n > 0),
    categoryCounts: counts,
  });
}

/**
 * Landlord-entered rent/deposit/expense notes follow notebook deletion, not the
 * platform's invoice retention policy. Preserve actual platform evidence and
 * unclassified financial audits; a notebook-only audit is not a new legal hold.
 */
export async function protectedPlatformFinancialInventory(executor: Executor, accountId: string, requestId: string): Promise<FinancialCounts> {
  const counts = await financialInventory(executor, accountId, requestId);
  const audits = await executor.select({ categories: retentionAuditTable.categoryCounts }).from(retentionAuditTable)
    .where(and(eq(retentionAuditTable.requestId, requestId), eq(retentionAuditTable.financialContext, true)));
  const protectedAudits = audits.filter(({ categories: c }) => {
    if (c.subscription_invoices > 0 || c.payment_transactions > 0) return true;
    if (c.rent_payments > 0 || c.security_deposits > 0 || c.expenses > 0) return false;
    return true; // Unclassified historic evidence requires a specific review.
  });
  return { ...counts, rent_payments: 0, security_deposits: 0, expenses: 0, financial_audit: protectedAudits.length };
}
