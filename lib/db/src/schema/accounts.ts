import { index, integer, pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

export const clientAccountsTable = pgTable(
  "client_accounts",
  {
    id: text("id").primaryKey(),
    email: text("email").notNull(),
    name: text("name").notNull().default(""),
    role: text("role").$type<"owner" | "landlord">().notNull().default("landlord"),
    planId: text("plan_id")
      .$type<"free" | "basic" | "plus" | "portfolio" | "five" | "twenty">()
      .notNull()
      .default("free"),
    tenantAllowance: integer("tenant_allowance").notNull().default(1),
    subscriptionStatus: text("subscription_status")
      .$type<"active" | "paused">()
      .notNull()
      .default("active"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("client_accounts_email_unique").on(table.email),
    index("client_accounts_role_idx").on(table.role),
  ],
);

export type ClientAccount = typeof clientAccountsTable.$inferSelect;
