import { Router, type RequestHandler } from "express";
import { getAuth } from "@clerk/express";
import { and, eq, desc, sql } from "drizzle-orm";
import { db, clientAccountsTable, tenantPrivacyRequestsTable, privateDocumentsTable, deletionRequestsTable } from "@workspace/db";
import { AttestDocumentConsentBody, AttestDocumentConsentParams, AttestDocumentConsentResponse,
  WithdrawDocumentConsentParams, WithdrawDocumentConsentResponse, GetTenantPrivacyParams, GetTenantPrivacyResponse,
  ListTenantPrivacyCasesResponse, ReviewTenantPrivacyCaseBody, ReviewTenantPrivacyCaseParams, ReviewTenantPrivacyCaseResponse,
  GetReviewedTenantDocumentParams, GetReviewedTenantDocumentResponse, ScanDocumentReviewsResponse, ScanDocumentReviewsBody } from "@workspace/api-zod";
import { caseDto, privacyDocuments, recordConsent, withdrawConsent, reviewPrivacyCase, scanDueReviews, listPrivacyCaseDtos } from "../lib/tenantPrivacyService";
import { getOrCreateClientAccount } from "../lib/accountService";
import { BillingError } from "../lib/billingError";
import { privateReviewUrl } from "../lib/privateStorage";
import { auditDocumentAccess } from "../lib/documentPrivacyGuard";
import { appendRetentionAudit } from "../lib/financialRetentionService";
import { deletionExecutionGate } from "../lib/recoveryAccess";

const router = Router();
const requireAccount: RequestHandler = async (req, res, next) => {
  const { userId } = getAuth(req);
  if (!userId) { res.status(401).json({ error: "Authentication required." }); return; }
  res.locals.account = await getOrCreateClientAccount(userId);
  res.set("Cache-Control", "no-store");
  next();
};
const requireOwner: RequestHandler = (req, res, next) => {
  if ((res.locals.account as typeof clientAccountsTable.$inferSelect).role !== "owner") {
    res.status(403).json({ error: "App-owner access required." }); return;
  }
  next();
};
router.use("/admin/tenant-privacy", requireAccount, requireOwner);
router.post("/documents/:id/consent", requireAccount, async (req, res) => {
  const { id } = AttestDocumentConsentParams.parse(req.params);
  const input = AttestDocumentConsentBody.parse(req.body);
  const account = res.locals.account as typeof clientAccountsTable.$inferSelect;
  await recordConsent(account.id, id, input);
  res.json(AttestDocumentConsentResponse.parse((await privacyDocuments(account.id, undefined, id))[0]));
});
router.post("/documents/:id/withdraw", requireAccount, async (req, res) => {
  const { id } = WithdrawDocumentConsentParams.parse(req.params);
  const c = await withdrawConsent(res.locals.account.id, id);
  res.json(WithdrawDocumentConsentResponse.parse(await caseDto(c)));
});
router.get("/tenants/:id/privacy", requireAccount, async (req, res) => {
  const { id } = GetTenantPrivacyParams.parse(req.params);
  const accountId = res.locals.account.id as string;
  const documents = await privacyDocuments(accountId, id);
  const cases = await db.select().from(tenantPrivacyRequestsTable).where(eq(tenantPrivacyRequestsTable.accountId, accountId)).orderBy(desc(tenantPrivacyRequestsTable.requestedAt)).limit(100);
  const related = cases.filter(c => c.tenantId === id || documents.some(d => d.id === c.documentId));
  res.json(GetTenantPrivacyResponse.parse({ documents, cases: await Promise.all(related.map(c => caseDto(c))), supportEmail: "support@mykiraydar.com" }));
});
router.get("/admin/tenant-privacy", async (_req, res) => {
  await appendRetentionAudit(db, "tenant_privacy_admin_list_viewed", res.locals.account.id);
  res.json(ListTenantPrivacyCasesResponse.parse(await listPrivacyCaseDtos()));
});
router.post("/admin/tenant-privacy/scan", async (req, res) => {
  const input = ScanDocumentReviewsBody.parse(req.body ?? {});
  const result = await scanDueReviews(input.after);
  await appendRetentionAudit(db, "tenant_privacy_manual_scan", res.locals.account.id);
  res.json(ScanDocumentReviewsResponse.parse(result));
});
router.post("/admin/tenant-privacy/:id/review", deletionExecutionGate, async (req, res) => {
  const { id } = ReviewTenantPrivacyCaseParams.parse(req.params);
  const input = ReviewTenantPrivacyCaseBody.parse(req.body);
  const c = await reviewPrivacyCase(id, res.locals.account.id, input);
  res.json(ReviewTenantPrivacyCaseResponse.parse(await caseDto(c, true)));
});
router.get("/admin/tenant-privacy/:id/documents/:documentId", async (req, res) => {
  const { id, documentId } = GetReviewedTenantDocumentParams.parse(req.params);
  const [c] = await db.select().from(tenantPrivacyRequestsTable).where(eq(tenantPrivacyRequestsTable.id, id));
  if (!c?.accountId || ["processing", "completed"].includes(c.status) || !c.reviewPurpose || !c.legalBasis || c.reviewedBy !== res.locals.account.id) {
    throw new BillingError("Record a documented owner-review purpose and lawful basis before accessing this case.", 409);
  }
  const documents = await privacyDocuments(c.accountId, c.scope === "tenant" ? c.tenantId ?? undefined : undefined, c.scope === "document" ? c.documentId ?? undefined : undefined);
  if (!documents.some(d => d.id === documentId)) throw new BillingError("Document not in authorised review scope.", 404);
  const [accountCase] = await db.select().from(deletionRequestsTable).where(eq(deletionRequestsTable.accountId, c.accountId));
  if (accountCase?.status === "processing") throw new BillingError("Account erasure has begun; no new document links.", 409);
  const [doc] = await db.select().from(privateDocumentsTable).where(and(eq(privateDocumentsTable.id, documentId), eq(privateDocumentsTable.clientId, c.accountId)));
  await auditDocumentAccess(c.accountId, doc.id, res.locals.account.id, "owner_review");
  res.json(GetReviewedTenantDocumentResponse.parse({ url: await privateReviewUrl(doc.objectPath) }));
});
export default router;
