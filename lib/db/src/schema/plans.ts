import { pgTable, text, integer, boolean, timestamp } from "drizzle-orm/pg-core";

export const plansTable = pgTable("tenant_plans", {
  id: text("id").primaryKey().$type<"free" | "basic" | "plus" | "portfolio" | "five" | "twenty">(),
  name: text("name").notNull(),
  maxTenants: integer("max_tenants").notNull(),
  monthlyPriceRupees: integer("monthly_price_rupees").notNull(),
  active: boolean("active").notNull().default(true),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
    .notNull()
    .defaultNow(),
});

export type Plan = typeof plansTable.$inferSelect;
