import { Router, type IRouter, type RequestHandler } from "express";
import { getAuth } from "@clerk/express";
import { desc, eq } from "drizzle-orm";
import { db, clientAccountsTable, deletionRequestsTable, retentionAuditTable } from "@workspace/db";
import { ExportDeletionRecordsBody, ProcessDeletionRequestBody, ProcessDeletionRequestParams, RequestAccountDeletionBody, GetFinancialRetentionPolicyResponse, GetFinancialRetentionAuditResponse } from "@workspace/api-zod";
import { getOrCreateClientAccount } from "../lib/accountService";
import { BillingError } from "../lib/billingError";
import { createDeletionRequest, processDeletion } from "../lib/deletionService";
import { privacyHtml, privacyInformation } from "../lib/privacyInformation";
import { streamPrivacyExport, deletionTenantRoster } from "../lib/privacyExport";
import { financialConfigurationStatus } from "../lib/financialRetentionConfig";
import { appendRetentionAudit } from "../lib/financialRetentionService";
import { deletionExecutionGate } from "../lib/recoveryAccess";

const router: IRouter = Router();
router.get("/privacy", (_req, res) => { res.json(privacyInformation); });
router.get(["/privacy/information", "/account-deletion"], (_req, res) => { res.type("html").send(privacyHtml()); });

router.use(["/account/deletion", "/admin/deletions"], async (req, res, next) => {
  const { userId } = getAuth(req);
  if (!userId) { res.status(401).json({ error: "Authentication required." }); return; }
  // Do not recreate an account if identity deletion succeeded but the completion
  // journal is still retrying the DB transaction.
  const [existing] = await db.select().from(clientAccountsTable).where(eq(clientAccountsTable.id, userId));
  const account = existing ?? await getOrCreateClientAccount(userId);
  res.locals.account = account;
  next();
});
// Match through Express itself, including its case/trailing-slash semantics.
// Never infer authorization from a raw URL string.
export const requireDeletionOwner: RequestHandler = (_req, res, next) => {
  if (res.locals.account?.role !== "owner") {
    res.status(403).json({ error: "App-owner access required." }); return;
  }
  next();
};
router.use("/admin/deletions", requireDeletionOwner);
router.get("/admin/deletions/financial-policy", async (_req, res) => {
  await appendRetentionAudit(db, "financial_configuration_viewed", res.locals.account.id);
  res.set("Cache-Control", "private, no-store").json(GetFinancialRetentionPolicyResponse.parse(financialConfigurationStatus()));
});
router.get("/admin/deletions/financial-audit", async (_req, res) => {
  await appendRetentionAudit(db, "retention_audit_viewed", res.locals.account.id);
  const events = await db.select().from(retentionAuditTable).orderBy(desc(retentionAuditTable.at)).limit(50);
  res.set("Cache-Control", "private, no-store").json(GetFinancialRetentionAuditResponse.parse({ events }));
});
router.get("/account/deletion/tenancies", async (_req, res) => {
  const [request] = await db.select().from(deletionRequestsTable).where(eq(deletionRequestsTable.accountId, res.locals.account.id));
  if (request && ["hold", "financial_review", "processing", "completed"].includes(request.status)) {
    res.status(409).json({ error: "Tenancy access is restricted during legal hold or erasure." }); return;
  }
  res.set("Cache-Control", "no-store").json(await deletionTenantRoster(res.locals.account.id));
});
const exporting = new Set<string>();
router.post("/account/deletion/export", async (req, res) => {
  const input = ExportDeletionRecordsBody.safeParse(req.body);
  if (!input.success) { res.status(400).json({ error: "Confirm EXPORT PRIVATE DATA and select a valid tenant." }); return; }
  const actorId = res.locals.account.id as string;
  if (exporting.has(actorId)) { res.status(409).json({ error: "An export is already running. Wait for it to finish." }); return; }
  exporting.add(actorId);
  try {
    req.log.info({ event: "private_export_requested", actorId }, "Authorised private export");
    await streamPrivacyExport(actorId, input.data.tenantId, res);
  } catch (error) {
    if (res.headersSent || res.destroyed) { res.destroy(); return; }
    if (error instanceof BillingError) { res.status(error.status).json({ error: error.message }); return; }
    res.status(503).json({ error: "Export failed. No records were deleted. Retry or contact support." });
  } finally { exporting.delete(actorId); }
});
router.get("/account/deletion", async (_req, res) => {
  const [request] = await db.select().from(deletionRequestsTable).where(eq(deletionRequestsTable.accountId, res.locals.account.id));
  const publicRequest = request ? { id: request.id, status: request.status, createdAt: request.createdAt,
    completedAt: request.completedAt, holdReviewAt: request.holdReviewAt,
    accessClosedAt: request.accessClosedAt, financialReviewAt: request.financialReviewAt } : null;
  res.set("Cache-Control", "no-store").json({ request: publicRequest, message: request?.status === "processing"
    ? "Administrator review is complete and erasure is being prepared. Account access is restricted. Billing termination and file-link expiry must be confirmed before erasure. Contact support for updates."
    : request?.status === "financial_review" ? "Account workspace access is closed pending financial-retention review. Records have not been erased, and this is not completed deletion or an indefinite legal hold. Contact support about your next review. Billing must still be cancelled separately."
    : request?.status === "hold" ? "A legal retention review is pending. Access is restricted. Contact support for the reason, next review date and applicable exception."
    : "Eligible notebook records and stored documents are due for deletion within 30 days of confirmed account closure. Specific recorded exceptions may delay some records. Requesting deletion does not cancel store renewal. Nothing is erased until completion is confirmed." });
});
router.post("/account/deletion", async (req, res) => {
  const parsed = RequestAccountDeletionBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Type DELETE MY ACCOUNT to confirm." }); return; }
  try {
    const request = await createDeletionRequest(res.locals.account.id, parsed.data.activeTenanciesAcknowledged);
    res.json({ request: { id: request.id, status: request.status, createdAt: request.createdAt }, message: "Deletion requested. Export any records you need. Eligible notebook records and stored files are due for removal within 30 days; specific recorded exceptions may delay some records. This is not completed deletion and does not cancel store renewal." });
  } catch (error) {
    if (error instanceof BillingError) { res.status(error.status).json({ error: error.message }); return; }
    throw error;
  }
});
router.get("/admin/deletions", async (req, res) => {
  await appendRetentionAudit(db, "restricted_deletion_cases_viewed", res.locals.account.id);
  req.log.info({ event: "privacy_review_access", actorId: res.locals.account.id }, "Authorised deletion-case access");
  res.set("Cache-Control", "no-store").json({ requests: await db.select().from(deletionRequestsTable).orderBy(deletionRequestsTable.createdAt) });
});
router.post("/admin/deletions/:id", deletionExecutionGate, async (req, res) => {
  const params = ProcessDeletionRequestParams.safeParse(req.params);
  const body = ProcessDeletionRequestBody.safeParse(req.body);
  if (!params.success || !body.success) { res.status(400).json({ error: "Explicit administrator review is required." }); return; }
  try { res.json(await processDeletion(params.data.id, body.data.decision, res.locals.account.id,
    { ...body.data, reviewAt: body.data.reviewAt?.toISOString() })); }
  catch (error) {
    if (error instanceof BillingError) { res.status(error.status).json({ error: error.message }); return; }
    req.log.warn("Account erasure paused; retry required");
    res.status(503).json({ error: "Erasure could not complete. The request and account binding remain for safe retry. Contact support." });
  }
});
export default router;
