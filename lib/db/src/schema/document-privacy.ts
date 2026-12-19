import { pgTable, uuid, text, timestamp, integer, uniqueIndex } from "drizzle-orm/pg-core";
import { privateDocumentsTable } from "./management";
import { sql } from "drizzle-orm";

export const documentConsentTable = pgTable("document_consent", {
  documentId: uuid("document_id").primaryKey().references(() => privateDocumentsTable.id, { onDelete: "cascade" }),
  status: text("status").$type<"granted" | "withdrawn">().notNull(),
  method: text("method").notNull(),
  noticeVersion: text("notice_version").notNull(),
  recordedBy: text("recorded_by").notNull(),
  recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull().defaultNow(),
  withdrawnAt: timestamp("withdrawn_at", { withTimezone: true }),
  kind: text("kind").notNull(),
  validUntil: text("valid_until"),
});

export const tenantPrivacyRequestsTable = pgTable("tenant_privacy_requests", {
  id: uuid("id").primaryKey(),
  accountId: text("account_id"),
  tenantId: uuid("tenant_id"),
  documentId: uuid("document_id"),
  scope: text("scope").$type<"tenant" | "document">().notNull(),
  reasonCode: text("reason_code").notNull(),
  status: text("status").$type<"requested" | "hold" | "processing" | "completed">().notNull().default("requested"),
  requestedAt: timestamp("requested_at", { withTimezone: true }).notNull().defaultNow(),
  processingAt: timestamp("processing_at", { withTimezone: true }),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  reviewedBy: text("reviewed_by"),
  reviewAt: timestamp("review_at", { withTimezone: true }),
  reason: text("reason"),
  legalBasis: text("legal_basis"),
  releaseDecision: text("release_decision"),
  tenancyResolution: text("tenancy_resolution"),
  reviewPurpose: text("review_purpose"),
}, t => [
  uniqueIndex("tenant_privacy_pending_tenant").on(t.tenantId).where(sql`${t.scope} = 'tenant' AND ${t.status} <> 'completed'`),
  uniqueIndex("tenant_privacy_pending_document").on(t.documentId).where(sql`${t.scope} = 'document' AND ${t.status} <> 'completed'`),
]);

// One aggregate per document/actor/action/hour, rather than unlimited view rows.
// No filenames, identity numbers, contents, signed URLs or free-text notes.
export const documentAccessAuditTable = pgTable("document_access_audit", {
  id: uuid("id").primaryKey(),
  accountId: text("account_id"),
  documentRef: uuid("document_ref").notNull(),
  actorRef: text("actor_ref").notNull(),
  action: text("action").notNull(),
  hour: text("hour").notNull(),
  count: integer("count").notNull().default(1),
}, t => [uniqueIndex("document_access_hour").on(t.documentRef, t.actorRef, t.action, t.hour)]);
