import { pgTable, text, uuid, integer, timestamp, index } from "drizzle-orm/pg-core";
import { clientAccountsTable } from "./accounts";

export const managementRecordsTable = pgTable("management_records", {
  id: uuid("id").primaryKey(),
  clientId: text("client_id").notNull().references(() => clientAccountsTable.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(),
  name: text("name").notNull().default(""),
  address: text("address").notNull().default(""),
  tenantId: uuid("tenant_id"),
  propertyId: uuid("property_id"),
  amount: integer("amount").notNull().default(0),
  date: text("date").notNull().default(""),
  month: text("month").notNull().default(""),
  category: text("category").notNull().default(""),
  note: text("note").notNull().default(""),
  status: text("status").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, table => [index("management_client_kind_idx").on(table.clientId, table.kind)]);

export const privateDocumentsTable = pgTable("private_documents", {
  id: uuid("id").primaryKey(),
  clientId: text("client_id").notNull().references(() => clientAccountsTable.id, { onDelete: "cascade" }),
  objectPath: text("object_path").notNull(),
  name: text("name").notNull(),
  contentType: text("content_type").notNull(),
  size: integer("size").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
