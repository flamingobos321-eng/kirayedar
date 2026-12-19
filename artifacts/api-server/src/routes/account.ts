import { getAuth } from "@clerk/express";
import { eq, and, desc, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { Router, type IRouter, type RequestHandler } from "express";
import {
  CreateTenantBody,
  CreateTenantResponse,
  DeleteTenantParams,
  GetAccountProfileResponse,
  ListTenantsResponse,
  UpdateTenantBody,
  UpdateTenantParams,
  UpdateTenantResponse,
} from "@workspace/api-zod";
import {
  clientAccountsTable,
  db,
  plansTable,
  tenantsTable, managementRecordsTable, privateDocumentsTable, documentConsentTable,
} from "@workspace/db";
import { billingAccountSummary, getOrCreateClientAccount } from "../lib/accountService";
import { tenantLimit, packageFeatures } from "../lib/packageCatalog";
import { calendarDate } from "../lib/managementPolicy";
import { privateFileMetadata } from "../lib/privateStorage";
import { requestTenantErasure, caseDto } from "../lib/tenantPrivacyService";
import { assertTenantNotUnderReview } from "../lib/documentPrivacyGuard";
import { BillingError } from "../lib/billingError";
import { tenantHasErasureIntent } from "../lib/recoveryLedger";
import { consentReviewDue } from "../lib/documentPrivacyGuard";
import { visibleTenantRecords } from "../lib/tenantRecoveryVisibility";

const router: IRouter = Router();

const requireAccount: RequestHandler = async (req, res, next): Promise<void> => {
  const { userId } = getAuth(req);
  if (!userId) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }

  const account = await getOrCreateClientAccount(userId);
  res.locals.account = account;
  next();
};

router.use(["/account", "/tenants"], requireAccount);

router.get("/account/profile", async (_req, res): Promise<void> => {
  const account = res.locals.account as typeof clientAccountsTable.$inferSelect;
  const tenantRows = await db
    .select({ id: tenantsTable.id })
    .from(tenantsTable)
    .where(eq(tenantsTable.clientId, account.id));

  res.json(
    GetAccountProfileResponse.parse({
      ...account,
      ...await billingAccountSummary(account.id),
      tenantCount: (await visibleTenantRecords(tenantRows)).length,
    }),
  );
});

router.get("/tenants", async (_req, res): Promise<void> => {
  const account = res.locals.account as typeof clientAccountsTable.$inferSelect;
  const tenants = await db
    .select()
    .from(tenantsTable)
    .where(eq(tenantsTable.clientId, account.id))
    .orderBy(desc(tenantsTable.createdAt));

  const visible = await visibleTenantRecords(tenants);
  res.json(ListTenantsResponse.parse({ tenants: visible }));
});

async function checkWritableAndWithinLimit(
  account: typeof clientAccountsTable.$inferSelect,
  res: Parameters<RequestHandler>[1],
): Promise<boolean> {
  if (account.subscriptionStatus !== "active") {
    res.status(403).json({ error: "This client account is paused." });
    return false;
  }

  const [plan] = await db
    .select()
    .from(plansTable)
    .where(eq(plansTable.id, account.planId))
    .limit(1);
  if (!plan) {
    res.status(403).json({ error: "The assigned package is unavailable." });
    return false;
  }

  const tenantRows = await db
    .select({ id: tenantsTable.id })
    .from(tenantsTable)
    .where(eq(tenantsTable.clientId, account.id));
  if ((await visibleTenantRecords(tenantRows)).length >= tenantLimit(account, plan.maxTenants)) {
    res.status(403).json({ error: "The tenant limit for this package has been reached." });
    return false;
  }
  return true;
}

async function validateTenantLinks(
  account: typeof clientAccountsTable.$inferSelect,
  data: { propertyId?: string | null; moveInDate?: string; moveOutDate?: string; agreementDate?: string; leaseEndDate?: string; documents?: { documentId?: string; kind: string; name: string }[] },
  res: Parameters<RequestHandler>[1],
  currentId?: string,
) {
  for (const value of [data.moveInDate, data.moveOutDate, data.agreementDate, data.leaseEndDate]) {
    if (value && !calendarDate.safeParse(value).success) { res.status(400).json({ error: "Use a valid date in YYYY-MM-DD format." }); return false; }
  }
  if (data.moveOutDate && (data.moveOutDate > new Date().toISOString().slice(0, 10) || (data.moveInDate && data.moveOutDate < data.moveInDate))) {
    res.status(400).json({ error: "Confirmed move-out must be today or in the past and not before move-in." }); return false;
  }
  if (data.leaseEndDate && data.agreementDate && data.leaseEndDate < data.agreementDate) {
    res.status(400).json({ error: "Lease expiry must be on or after the agreement date." }); return false;
  }
  if (data.propertyId) {
    if (!/^[0-9a-f-]{36}$/i.test(data.propertyId)) { res.status(400).json({ error: "Invalid property." }); return false; }
    const [property] = await db.select().from(managementRecordsTable).where(and(eq(managementRecordsTable.id, data.propertyId), eq(managementRecordsTable.clientId, account.id), eq(managementRecordsTable.kind, "properties")));
    if (!property) { res.status(404).json({ error: "Property not found." }); return false; }
  }
  if (data.documents) {
    const allTenants = await db.select().from(tenantsTable).where(eq(tenantsTable.clientId, account.id));
    const current = allTenants.find(t => t.id === currentId);
    if (current?.documents.some(d => d.documentId && !data.documents!.some(n => n.documentId === d.documentId))) {
      throw new BillingError("Use document withdrawal/review to remove a stored document; detaching its reference would leave the private file behind.", 409);
    }
    for (const doc of data.documents) {
      if (!doc.documentId) continue; // Historical local-only metadata is preserved.
      const [stored] = await db.select().from(privateDocumentsTable).where(and(eq(privateDocumentsTable.id, doc.documentId), eq(privateDocumentsTable.clientId, account.id)));
      if (!stored) { res.status(404).json({ error: "Document not found." }); return false; }
      if (allTenants.some(t => t.id !== currentId && t.documents.some(d => d.documentId === doc.documentId))) throw new BillingError("This document is already linked to another tenant.", 409);
      if (current?.documents.some(d => d.documentId === doc.documentId)) continue;
      if (!packageFeatures(account.planId).canDocuments) {
        const existing = await db.select({ documents: tenantsTable.documents }).from(tenantsTable).where(eq(tenantsTable.clientId, account.id));
        if (!existing.some(t => t.documents.some(d => d.documentId === doc.documentId))) {
          res.status(403).json({ error: "New document storage requires Basic or higher." }); return false;
        }
      }
      try {
        const metadata = await privateFileMetadata(stored.objectPath);
        if (Number(metadata.size) !== stored.size || metadata.contentType !== stored.contentType) throw new Error("Mismatch");
      } catch { res.status(409).json({ error: "A document has not finished uploading or its file type/size does not match." }); return false; }
    }
  }
  return true;
}

async function enforceLockedDocumentBindings(tx: Pick<typeof db, "select">, accountId: string, currentId: string | undefined, docs?: { documentId?: string }[]) {
  if (!docs) return;
  const tenants = await tx.select().from(tenantsTable).where(eq(tenantsTable.clientId, accountId));
  const current = tenants.find(t => t.id === currentId);
  if (current?.documents.some(d => d.documentId && !docs.some(n => n.documentId === d.documentId))) {
    throw new BillingError("Stored files must go through document withdrawal/review.", 409);
  }
  for (const doc of docs) {
    if (!doc.documentId) continue;
    if (tenants.some(t => t.id !== currentId && t.documents.some(d => d.documentId === doc.documentId))) throw new BillingError("Document already belongs to another tenant.", 409);
    if (current?.documents.some(d => d.documentId === doc.documentId)) continue;
    const [owned] = await tx.select().from(privateDocumentsTable).where(and(eq(privateDocumentsTable.id, doc.documentId), eq(privateDocumentsTable.clientId, accountId)));
    const [consent] = await tx.select().from(documentConsentTable).where(eq(documentConsentTable.documentId, doc.documentId));
    if (!owned || !consent || consent.status !== "granted" || consentReviewDue(consent.validUntil)) throw new BillingError("New document consent/expiry requires review.", 409);
  }
}

router.post("/tenants", async (req, res): Promise<void> => {
  const body = CreateTenantBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  const account = res.locals.account as typeof clientAccountsTable.$inferSelect;
  if (!(await validateTenantLinks(account, body.data, res))) return;
  const tenant = await db.transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(711110)`);
    await enforceLockedDocumentBindings(tx, account.id, undefined, body.data.documents);
    const [locked] = await tx.select().from(clientAccountsTable).where(eq(clientAccountsTable.id, account.id)).for("update");
    if (!locked || locked.subscriptionStatus !== "active") return null;
    const [plan] = await tx.select().from(plansTable).where(eq(plansTable.id, locked.planId));
    const rows = await tx.select({ id: tenantsTable.id }).from(tenantsTable).where(eq(tenantsTable.clientId, locked.id));
    if (!plan || (await visibleTenantRecords(rows)).length >= tenantLimit(locked, plan.maxTenants)) return null;
    const [created] = await tx
    .insert(tenantsTable)
    .values({
      id: randomUUID(),
      clientId: account.id,
      ...body.data,
    })
    .returning();
    return created;
  });
  if (!tenant) { res.status(403).json({ error: "The account is paused or its tenant allowance has been reached." }); return; }

  res.status(201).json(CreateTenantResponse.parse(tenant));
});

router.patch("/tenants/:id", async (req, res): Promise<void> => {
  const params = UpdateTenantParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const body = UpdateTenantBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  const account = res.locals.account as typeof clientAccountsTable.$inferSelect;
  if (account.subscriptionStatus !== "active") {
    res.status(403).json({ error: "This client account is paused." });
    return;
  }
  await assertTenantNotUnderReview(params.data.id);
  if (await tenantHasErasureIntent(params.data.id)) throw new BillingError("This tenant's erasure has started and cannot be reopened.", 409);
  if (!(await validateTenantLinks(account, body.data, res, params.data.id))) return;

  const tenant = await db.transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(711110)`);
    const [locked] = await tx.select().from(clientAccountsTable).where(eq(clientAccountsTable.id, account.id)).for("update");
    if (locked?.subscriptionStatus !== "active") throw new BillingError("Account access is paused.", 409);
    await assertTenantNotUnderReview(params.data.id);
    await enforceLockedDocumentBindings(tx, account.id, params.data.id, body.data.documents);
    const [updated] = await tx.update(tenantsTable).set(body.data).where(and(eq(tenantsTable.id, params.data.id), eq(tenantsTable.clientId, account.id))).returning();
    return updated;
  });
  if (!tenant) {
    res.status(404).json({ error: "Tenant not found." });
    return;
  }

  res.json(UpdateTenantResponse.parse(tenant));
});

router.delete("/tenants/:id", async (req, res): Promise<void> => {
  const params = DeleteTenantParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const account = res.locals.account as typeof clientAccountsTable.$inferSelect;
  if (account.subscriptionStatus !== "active") {
    res.status(403).json({ error: "This client account is paused." });
    return;
  }

  const request = await requestTenantErasure(account.id, params.data.id);
  res.json(await caseDto(request));
});

export default router;
