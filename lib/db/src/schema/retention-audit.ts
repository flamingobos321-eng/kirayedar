import { boolean, index, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

// Intentionally not a child of accounts: account erasure must not cascade this
// minimal review journal. No raw financial rows, notes, KYC or document bytes.
export const retentionAuditTable = pgTable("retention_audit_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  actorId: text("actor_id").notNull(),
  requestId: uuid("request_id"),
  action: text("action").notNull(),
  financialContext: boolean("financial_context").notNull().default(false),
  categoryCounts: jsonb("category_counts").$type<Record<string, number>>().notNull(),
}, t => [index("retention_audit_request_idx").on(t.requestId)]);
