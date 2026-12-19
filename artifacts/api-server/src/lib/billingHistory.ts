import { desc, eq } from "drizzle-orm";
import { db, billingAccountsTable, billingReceiptsTable, clientAccountsTable, deletionRequestsTable } from "@workspace/db";
import { GetBillingResponse } from "@workspace/api-zod";
import { billingIsTerminated } from "./deletionPolicy";

/** Local history only. Never contacts a provider or extends paid entitlement. */
export async function billingView(accountId: string) {
  const [deletion] = await db.select().from(deletionRequestsTable).where(eq(deletionRequestsTable.accountId, accountId));
  const [billing] = await db.select().from(billingAccountsTable).where(eq(billingAccountsTable.accountId, accountId));
  const restricted = Boolean(deletion && (deletion.accessClosedAt || ["financial_review", "hold", "processing"].includes(deletion.status)));
  const base = {
    accessRestricted: restricted, status: billing?.status ?? "none",
    cancelAtPeriodEnd: billing?.cancelAtPeriodEnd ?? false,
    subscriptionOpen: Boolean(billing?.membershipId && !billingIsTerminated(billing.providerStatus)),
    // Retired checkout, portal and receipt URLs are never returned, even if stored.
    manageUrl: null, checkoutUrl: null, checkoutPlanId: null, configured: false,
  };
  if (restricted) return GetBillingResponse.parse({
    ...base, planId: null, billingInterval: null, periodEnd: null, paidThrough: null,
    billedAmount: null, tenantAllowance: null, receipts: [],
  });
  const [account] = await db.select().from(clientAccountsTable).where(eq(clientAccountsTable.id, accountId));
  const receipts = await db.select().from(billingReceiptsTable)
    .where(eq(billingReceiptsTable.accountId, accountId)).orderBy(desc(billingReceiptsTable.createdAt)).limit(50);
  return GetBillingResponse.parse({
    ...base, planId: account?.planId ?? "free",
    periodEnd: billing?.periodEnd ?? null, paidThrough: billing?.paidThrough ?? null,
    billingInterval: billing?.billingInterval ?? null, billedAmount: billing?.expectedAmount ?? null,
    tenantAllowance: billing?.tenantAllowance ?? null,
    receipts: receipts.map(receipt => ({ ...receipt, amount: Number(receipt.amount), receiptUrl: null })),
  });
}
