import { index, integer, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { clientAccountsTable } from "./accounts";

export type TenantDocumentMetadata = {
  kind:
    | "Agreement copy"
    | "PAN card"
    | "Aadhaar card"
    | "Driving licence"
    | "College / School ID";
  name: string;
  documentId?: string;
};

export const tenantsTable = pgTable(
  "tenants",
  {
    id: uuid("id").primaryKey(),
    clientId: text("client_id")
      .notNull()
      .references(() => clientAccountsTable.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    phone: text("phone").notNull().default(""),
    moveInDate: text("move_in_date").notNull().default(""),
    moveOutDate: text("move_out_date").notNull().default(""),
    agreementDate: text("agreement_date").notNull().default(""),
    leaseEndDate: text("lease_end_date").notNull().default(""),
    propertyId: uuid("property_id"),
    rentDueDay: integer("rent_due_day").notNull().default(1),
    rent: integer("rent").notNull(),
    deposit: integer("deposit").notNull().default(0),
    documents: jsonb("documents")
      .$type<TenantDocumentMetadata[]>()
      .notNull()
      .default([]),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("tenants_client_created_idx").on(table.clientId, table.createdAt)],
);

export type TenantRecord = typeof tenantsTable.$inferSelect;
