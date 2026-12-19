import { getAuth } from "@clerk/express";
import { and, count, desc, eq } from "drizzle-orm";
import { Router, type IRouter, type RequestHandler } from "express";
import {
  ListClientsResponse,
  UpdateClientPackageBody,
  UpdateClientPackageParams,
  UpdateClientPackageResponse,
  UpdatePlanBody,
  UpdatePlanParams,
  UpdatePlanResponse,
  UpdateSupportRequestBody, UpdateSupportRequestParams,
} from "@workspace/api-zod";
import {
  clientAccountsTable,
  billingAccountsTable,
  db,
  plansTable,
  tenantsTable,
  managementRecordsTable,
  deletionRequestsTable,
} from "@workspace/db";
import { billingAccountSummary, getOrCreateClientAccount } from "../lib/accountService";
import { finalPlans, tenantLimit } from "../lib/packageCatalog";

const router: IRouter = Router();

const requireOwner: RequestHandler = async (req, res, next): Promise<void> => {
  const { userId } = getAuth(req);
  if (!userId) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }
  const account = await getOrCreateClientAccount(userId);
  if (account.role !== "owner") {
    res.status(403).json({ error: "App-owner access required." });
    return;
  }
  res.locals.account = account;
  next();
};

router.use("/admin", requireOwner);

router.get("/admin/support", async (_req, res) => {
  const requests = await db.select({ id: managementRecordsTable.id, email: clientAccountsTable.email, note: managementRecordsTable.note, status: managementRecordsTable.status, createdAt: managementRecordsTable.createdAt })
    .from(managementRecordsTable).innerJoin(clientAccountsTable, eq(clientAccountsTable.id, managementRecordsTable.clientId))
    .where(eq(managementRecordsTable.kind, "support")).orderBy(desc(managementRecordsTable.createdAt));
  requests.sort((a, b) => Number(b.status === "priority") - Number(a.status === "priority"));
  res.json({ requests });
});
router.patch("/admin/support/:id", async (req, res) => {
  const params = UpdateSupportRequestParams.safeParse(req.params);
  const body = UpdateSupportRequestBody.safeParse(req.body);
  if (!params.success || !body.success) { res.status(400).json({ error: "Invalid support request." }); return; }
  const updated = await db.update(managementRecordsTable).set({ status: body.data.status })
    .where(and(eq(managementRecordsTable.id, params.data.id), eq(managementRecordsTable.kind, "support"))).returning();
  if (!updated.length) { res.status(404).json({ error: "Support request not found." }); return; }
  res.sendStatus(204);
});

router.get("/admin/clients", async (_req, res): Promise<void> => {
  const clients = await db
    .select()
    .from(clientAccountsTable)
    .where(eq(clientAccountsTable.role, "landlord"))
    .orderBy(desc(clientAccountsTable.createdAt));

  const enriched = await Promise.all(
    clients.map(async (client) => {
      const [tenantCount] = await db
        .select({ value: count() })
        .from(tenantsTable)
        .where(eq(tenantsTable.clientId, client.id));
      return { ...client, ...await billingAccountSummary(client.id), tenantCount: tenantCount.value };
    }),
  );

  res.json(ListClientsResponse.parse({ clients: enriched }));
});

router.patch("/admin/clients/:id", async (req, res): Promise<void> => {
  const params = UpdateClientPackageParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [deletion] = await db.select().from(deletionRequestsTable).where(eq(deletionRequestsTable.accountId, params.data.id));
  if (deletion && ["hold", "processing"].includes(deletion.status)) {
    res.status(409).json({ error: "This account is restricted for deletion/retention review." }); return;
  }
  const body = UpdateClientPackageBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  const [client] = await db
    .select()
    .from(clientAccountsTable)
    .where(
      and(
        eq(clientAccountsTable.id, params.data.id),
        eq(clientAccountsTable.role, "landlord"),
      ),
    )
    .limit(1);
  if (!client) {
    res.status(404).json({ error: "Client not found." });
    return;
  }
  const [billing] = await db.select().from(billingAccountsTable)
    .where(eq(billingAccountsTable.accountId, client.id));
  if (billing?.membershipId && (body.data.planId !== client.planId ||
      (body.data.tenantAllowance !== undefined && body.data.tenantAllowance !== client.tenantAllowance))) {
    res.status(409).json({ error: "This client's package is managed by their verified subscription. You can still pause or unpause the account." });
    return;
  }

  const [plan] = await db
    .select()
    .from(plansTable)
    .where(eq(plansTable.id, body.data.planId))
    .limit(1);
  if (!plan) {
    res.status(404).json({ error: "Package not found." });
    return;
  }

  const [tenantCount] = await db
    .select({ value: count() })
    .from(tenantsTable)
    .where(eq(tenantsTable.clientId, client.id));
  const allowance = body.data.tenantAllowance ?? client.tenantAllowance;
  if (tenantCount.value > tenantLimit({ planId: body.data.planId, tenantAllowance: allowance }, plan.maxTenants)) {
    res.status(409).json({
      error: `This client has ${tenantCount.value} tenants; the selected package allows ${plan.maxTenants}.`,
    });
    return;
  }

  const updated = await db.transaction(async tx => {
    await tx.select().from(clientAccountsTable).where(eq(clientAccountsTable.id, client.id)).for("update");
    const [currentCount] = await tx.select({ n: count() }).from(tenantsTable).where(eq(tenantsTable.clientId, client.id));
    if (currentCount.n > tenantLimit({ planId: body.data.planId, tenantAllowance: allowance }, plan.maxTenants)) return null;
    const [record] = await tx.update(clientAccountsTable).set({
      planId: body.data.planId, tenantAllowance: allowance, subscriptionStatus: body.data.subscriptionStatus, updatedAt: new Date(),
    }).where(eq(clientAccountsTable.id, client.id)).returning();
    return record;
  });
  if (!updated) { res.status(409).json({ error: "Tenant usage changed. Refresh before assigning this package." }); return; }

  res.json(
    UpdateClientPackageResponse.parse({
      ...updated,
      ...await billingAccountSummary(client.id),
      tenantCount: tenantCount.value,
    }),
  );
});

router.patch("/admin/plans/:id", async (req, res): Promise<void> => {
  const params = UpdatePlanParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const body = UpdatePlanBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  const catalog = finalPlans.find(p => p.id === params.data.id);
  const fixed = catalog ? { maxTenants: catalog.maxTenants, price: catalog.monthlyPriceRupees }
    : params.data.id === "five" ? { maxTenants: 5, price: 50 } : { maxTenants: 20, price: 100 };
  if (body.data.maxTenants !== fixed.maxTenants || body.data.monthlyPriceRupees !== fixed.price) {
    res.status(409).json({ error: "Package limits and INR prices are fixed to the verified billing plans. You may edit the name and availability." });
    return;
  }

  const [existing] = await db
    .select()
    .from(plansTable)
    .where(eq(plansTable.id, params.data.id))
    .limit(1);
  if (!existing) {
    res.status(404).json({ error: "Package not found." });
    return;
  }

  const clients = await db
    .select({ id: clientAccountsTable.id })
    .from(clientAccountsTable)
    .where(eq(clientAccountsTable.planId, existing.id));
  for (const client of clients) {
    const [tenantCount] = await db
      .select({ value: count() })
      .from(tenantsTable)
      .where(eq(tenantsTable.clientId, client.id));
    if (tenantCount.value > body.data.maxTenants) {
      res.status(409).json({
        error: `A client on this package has ${tenantCount.value} tenants. The limit cannot be reduced below that.`,
      });
      return;
    }
  }

  const [updated] = await db
    .update(plansTable)
    .set({ ...body.data, updatedAt: new Date() })
    .where(eq(plansTable.id, existing.id))
    .returning();
  res.json(UpdatePlanResponse.parse(updated));
});

export default router;
