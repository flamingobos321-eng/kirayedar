import { boolean, index, integer, numeric, pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { clientAccountsTable } from "./accounts";

export const billingAccountsTable = pgTable("billing_accounts", {
  accountId: text("account_id").primaryKey().references(() => clientAccountsTable.id),
  membershipId: text("membership_id"),
  planId: text("plan_id").$type<"basic" | "plus" | "portfolio" | "five" | "twenty">(),
  providerPlanId: text("provider_plan_id"),
  expectedAmount: integer("expected_amount"),
  billingPeriodDays: integer("billing_period_days").notNull().default(30),
  billingInterval: text("billing_interval").$type<"monthly" | "yearly">().notNull().default("monthly"),
  tenantAllowance: integer("tenant_allowance"),
  status: text("status").$type<"none" | "pending" | "active" | "past_due" | "canceling" | "expired" | "failed">().notNull().default("none"),
  periodEnd: timestamp("period_end", { withTimezone: true, mode: "date" }),
  paidThrough: timestamp("paid_through", { withTimezone: true, mode: "date" }),
  accessPaymentId: text("access_payment_id"),
  providerStatus: text("provider_status"),
  cancelAtPeriodEnd: boolean("cancel_at_period_end").notNull().default(false),
  manageUrl: text("manage_url"),
  verifiedAt: timestamp("verified_at", { withTimezone: true, mode: "date" }),
}, (t) => [uniqueIndex("billing_membership_unique").on(t.membershipId)]);

export const billingCheckoutsTable = pgTable("billing_checkouts", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull().references(() => clientAccountsTable.id),
  planId: text("plan_id").$type<"basic" | "plus" | "portfolio" | "five" | "twenty">().notNull(),
  providerPlanId: text("provider_plan_id"),
  expectedAmount: integer("expected_amount"),
  billingPeriodDays: integer("billing_period_days").notNull().default(30),
  billingInterval: text("billing_interval").$type<"monthly" | "yearly">().notNull().default("monthly"),
  tenantAllowance: integer("tenant_allowance"),
  purchaseUrl: text("purchase_url").notNull(),
  completed: boolean("completed").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
}, (t) => [index("billing_checkouts_account_idx").on(t.accountId)]);

export const billingReceiptsTable = pgTable("billing_receipts", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull().references(() => clientAccountsTable.id),
  membershipId: text("membership_id"),
  amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
  currency: text("currency").notNull(),
  status: text("status").notNull(),
  paidAt: timestamp("paid_at", { withTimezone: true, mode: "date" }),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull(),
  failureMessage: text("failure_message"),
}, (t) => [index("billing_receipts_account_idx").on(t.accountId)]);

// The signing key is encrypted with the server's SESSION_SECRET, never returned by an API.
export const billingWebhooksTable = pgTable("billing_webhooks", {
  id: text("id").primaryKey(),
  endpoint: text("endpoint").notNull(),
  encryptedSecret: text("encrypted_secret").notNull(),
});

export const billingEventsTable = pgTable("billing_events", {
  id: text("id").primaryKey(),
  processedAt: timestamp("processed_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertBillingAccountSchema = createInsertSchema(billingAccountsTable);
export type BillingAccount = typeof billingAccountsTable.$inferSelect;
