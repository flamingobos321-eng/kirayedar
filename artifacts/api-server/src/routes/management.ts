import { Router, type IRouter } from "express";
import { getAuth } from "@clerk/express";
import { and, eq, desc, count } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { SaveManagementRecordBody, GetManagementResponse, DeleteManagementRecordParams } from "@workspace/api-zod";
import { db, managementRecordsTable as records, tenantsTable, clientAccountsTable, type ClientAccount } from "@workspace/db";
import { getOrCreateClientAccount } from "../lib/accountService";
import { packageFeatures } from "../lib/packageCatalog";
import { buildReminders, calendarDate, rentMonth } from "../lib/managementPolicy";

const router: IRouter = Router();
router.use("/management", async (req, res, next) => {
  const { userId } = getAuth(req);
  if (!userId) { res.status(401).json({ error: "Authentication required" }); return; }
  res.locals.account = await getOrCreateClientAccount(userId);
  next();
});

router.get("/management", async (_req, res) => {
  const account = res.locals.account as ClientAccount;
  const features = packageFeatures(account.planId);
  const items = await db.select().from(records).where(eq(records.clientId, account.id)).orderBy(desc(records.createdAt));
  const tenants = await db.select().from(tenantsTable).where(eq(tenantsTable.clientId, account.id));
  res.json(GetManagementResponse.parse({ records: items, ...features,
    reminders: account.planId === "free" ? [] : buildReminders(tenants, items.filter(r => r.kind === "payments"), features.canReports),
  }));
});

router.post("/management/:kind", async (req, res) => {
  const account = res.locals.account as ClientAccount;
  if (account.subscriptionStatus !== "active") { res.status(403).json({ error: "This account is paused." }); return; }
  const kind = req.params.kind;
  if (!["properties", "payments", "expenses", "support"].includes(kind)) { res.status(404).json({ error: "Unknown record type" }); return; }
  const parsed = SaveManagementRecordBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }
  const data = parsed.data;
  const features = packageFeatures(account.planId);
  if (kind === "expenses" && !features.canExpenses) { res.status(403).json({ error: "Expense tracking requires Basic or higher." }); return; }
  if (kind === "properties" && !data.name?.trim()) { res.status(400).json({ error: "Property name is required." }); return; }
  if (kind === "support" && (!data.note?.trim() || data.id)) { res.status(400).json({ error: "A new support request needs a message." }); return; }
  if (["payments", "expenses"].includes(kind) && (!data.amount || !calendarDate.safeParse(data.date).success)) {
    res.status(400).json({ error: "A positive amount and valid YYYY-MM-DD date are required." }); return;
  }
  if (kind === "payments" && (!data.tenantId || !rentMonth.safeParse(data.month).success)) {
    res.status(400).json({ error: "Choose a tenant and rent month (YYYY-MM)." }); return;
  }
  if (data.tenantId) {
    const [tenant] = await db.select().from(tenantsTable).where(and(eq(tenantsTable.id, data.tenantId), eq(tenantsTable.clientId, account.id)));
    if (!tenant) { res.status(404).json({ error: "Tenant not found." }); return; }
    if (kind === "payments") { data.propertyId = tenant.propertyId; data.name = tenant.name; }
  }
  if (data.propertyId) {
    const [property] = await db.select().from(records).where(and(eq(records.id, data.propertyId), eq(records.clientId, account.id), eq(records.kind, "properties")));
    if (!property) { res.status(404).json({ error: "Property not found." }); return; }
  }
  const result = await db.transaction(async tx => {
    // Serializes limits with tenant and owner package updates.
    await tx.select().from(clientAccountsTable).where(eq(clientAccountsTable.id, account.id)).for("update");
    if (kind === "properties" && !data.id && !features.multipleProperties) {
      const [total] = await tx.select({ n: count() }).from(records).where(and(eq(records.clientId, account.id), eq(records.kind, "properties")));
      if (total.n >= 1) return { error: "Multiple properties require Plus or Portfolio.", status: 403 } as const;
    }
    const values = { ...data, kind, ...(kind === "support" ? { date: new Date().toISOString().slice(0, 10), status: features.prioritySupport ? "priority" : "open" } : {}) };
    if (data.id) {
      const [item] = await tx.update(records).set(values).where(and(eq(records.id, data.id), eq(records.clientId, account.id), eq(records.kind, kind))).returning();
      return item ?? { error: "Record not found.", status: 404 } as const;
    }
    const [item] = await tx.insert(records).values({ ...values, id: randomUUID(), clientId: account.id }).returning();
    return item;
  });
  if ("error" in result) { res.status(result.status).json({ error: result.error }); return; }
  res.json(result);
});

router.delete("/management/:kind/:id", async (req, res) => {
  const account = res.locals.account as ClientAccount;
  if (account.subscriptionStatus !== "active") { res.status(403).json({ error: "This account is paused." }); return; }
  const kind = req.params.kind;
  if (!DeleteManagementRecordParams.safeParse(req.params).success) { res.status(400).json({ error: "Invalid record." }); return; }
  if (kind === "properties") {
    const [tenant] = await db.select({ id: tenantsTable.id }).from(tenantsTable).where(and(eq(tenantsTable.clientId, account.id), eq(tenantsTable.propertyId, req.params.id))).limit(1);
    const [linked] = await db.select({ id: records.id }).from(records).where(and(eq(records.clientId, account.id), eq(records.propertyId, req.params.id))).limit(1);
    if (tenant || linked) { res.status(409).json({ error: "This property is linked to tenants or financial records. Reassign them before deleting it." }); return; }
  }
  const deleted = await db.delete(records).where(and(eq(records.id, req.params.id), eq(records.clientId, account.id), eq(records.kind, kind))).returning();
  if (!deleted.length) { res.status(404).json({ error: "Record not found." }); return; }
  res.sendStatus(204);
});
export default router;
