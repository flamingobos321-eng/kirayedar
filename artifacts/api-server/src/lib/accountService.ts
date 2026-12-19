import { clerkClient } from "@clerk/express";
import { eq } from "drizzle-orm";
import { db, clientAccountsTable, billingAccountsTable, type ClientAccount } from "@workspace/db";
import { accountDisplayName } from "./accountName";

async function enforceBillingExpiry(account: ClientAccount) {
  return db.transaction(async (tx) => {
    const [current] = await tx.select().from(clientAccountsTable).where(eq(clientAccountsTable.id, account.id)).for("update");
    const [billing] = await tx.select().from(billingAccountsTable).where(eq(billingAccountsTable.accountId, account.id));
    if (billing?.membershipId && (!billing.paidThrough || billing.paidThrough <= new Date() ||
        !billing.periodEnd || billing.periodEnd <= new Date())) {
      const [updated] = await tx.update(clientAccountsTable).set({ planId: "free", updatedAt: new Date() })
        .where(eq(clientAccountsTable.id, account.id)).returning();
      return updated;
    }
    return current;
  });
}

export async function billingAccountSummary(accountId: string) {
  const [billing] = await db.select().from(billingAccountsTable).where(eq(billingAccountsTable.accountId, accountId));
  const expired = billing?.membershipId && (!billing.paidThrough || billing.paidThrough <= new Date()) &&
    ["active", "canceling"].includes(billing.status);
  return { billingStatus: expired ? "expired" : billing?.status ?? "none", billingRenewsAt: billing?.periodEnd ?? null, billingManaged: Boolean(billing?.membershipId) };
}

export async function getOrCreateClientAccount(clerkUserId: string) {
  const [existing] = await db
    .select()
    .from(clientAccountsTable)
    .where(eq(clientAccountsTable.id, clerkUserId))
    .limit(1);

  if (existing) {
    const ownerEmail = process.env.APP_OWNER_EMAIL?.trim().toLowerCase();
    if (
      ownerEmail &&
      existing.email.trim().toLowerCase() === ownerEmail &&
      existing.role !== "owner"
    ) {
      const [promoted] = await db
        .update(clientAccountsTable)
        .set({ role: "owner", updatedAt: new Date() })
        .where(eq(clientAccountsTable.id, clerkUserId))
        .returning();
      return enforceBillingExpiry(promoted);
    }
    return enforceBillingExpiry(existing);
  }

  const clerkUser = await clerkClient.users.getUser(clerkUserId);
  const primaryEmail = clerkUser.primaryEmailAddress;
  const email = primaryEmail?.emailAddress?.trim().toLowerCase();
  if (!email || primaryEmail?.verification?.status !== "verified") {
    throw new Error("A verified primary email is required to create an account.");
  }
  const ownerEmail = process.env.APP_OWNER_EMAIL?.trim().toLowerCase();
  const name = accountDisplayName(clerkUser, email);

  const [created] = await db
    .insert(clientAccountsTable)
    .values({
      id: clerkUserId,
      email,
      name,
      role: ownerEmail && email === ownerEmail ? "owner" : "landlord",
      planId: "free",
      subscriptionStatus: "active",
    })
    .onConflictDoNothing({ target: clientAccountsTable.id })
    .returning();

  if (created) return created;

  const [afterConflict] = await db
    .select()
    .from(clientAccountsTable)
    .where(eq(clientAccountsTable.id, clerkUserId))
    .limit(1);
  if (!afterConflict) throw new Error("Could not create the client account.");
  return afterConflict;
}
