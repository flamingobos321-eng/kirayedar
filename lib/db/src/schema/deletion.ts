import { jsonb, pgTable, text, timestamp, uuid, uniqueIndex } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";

// No cascade: requests are also the retry journal for external storage/identity work.
export const deletionRequestsTable = pgTable("account_deletion_requests", {
  id: uuid("id").primaryKey(),
  accountId: text("account_id"),
  status: text("status").$type<"requested" | "financial_review" | "hold" | "processing" | "completed">().notNull().default("requested"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  processingAt: timestamp("processing_at", { withTimezone: true }),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  accessClosedAt: timestamp("access_closed_at", { withTimezone: true }),
  financialReviewAt: timestamp("financial_review_at", { withTimezone: true }),
  financialReviewAdminId: text("financial_review_admin_id"),
  financialReviewReason: text("financial_review_reason"),
  holdReason: text("hold_reason"),
  holdScope: text("hold_scope"),
  holdReleaseCriteria: text("hold_release_criteria"),
  holdAdminId: text("hold_admin_id"),
  holdReviewAt: timestamp("hold_review_at", { withTimezone: true }),
  tenancyResolution: text("tenancy_resolution"),
  events: jsonb("events").$type<{ at: string; actorId: string; action: string; note: string }[]>().notNull().default([]),
}, t => [uniqueIndex("deletion_account_unique").on(t.accountId)]);
export const insertDeletionRequestSchema = createInsertSchema(deletionRequestsTable);
