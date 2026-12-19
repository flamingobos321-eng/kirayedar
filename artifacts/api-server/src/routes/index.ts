import { Router, type IRouter } from "express";
import healthRouter from "./health";
import accountRouter from "./account";
import adminRouter from "./admin";
import plansRouter from "./plans";
import billingRouter from "./billingHistory";
import managementRouter from "./management";
import documentsRouter from "./documents";
import privacyRouter from "./privacy";
import tenantPrivacyRouter from "./tenantPrivacy";
import reviewerPilotRouter from "./reviewerPilot";
import { getAuth } from "@clerk/express";
import { db, deletionRequestsTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const router: IRouter = Router();

if (process.env.NODE_ENV === "development" && !process.env.REPLIT_DEPLOYMENT) {
  router.use("/reviewer-pilot", reviewerPilotRouter);
}
router.use(privacyRouter);
router.use(tenantPrivacyRouter);
// Fail closed once review freezes an account. Keep status and billing cancellation
// available, but never issue new file links or allow purchases/data changes.
router.use(async (req, res, next) => {
  const { userId } = getAuth(req);
  if (!userId || req.path === "/account/profile" || (req.method === "GET" && req.path === "/plans") ||
    (req.path.startsWith("/billing") && (req.method === "GET" || req.path === "/billing/cancel"))) {
    next(); return;
  }
  const [request] = await db.select().from(deletionRequestsTable).where(eq(deletionRequestsTable.accountId, userId));
  if (request && ["processing", "hold", "financial_review"].includes(request.status)) {
    res.status(409).json({ error: "Account access is restricted for deletion/retention review. Open Privacy & account deletion or contact support." }); return;
  }
  next();
});
router.use(healthRouter);
router.use(plansRouter);
router.use(billingRouter);
router.use(managementRouter);
router.use(documentsRouter);
router.use(accountRouter);
router.use(adminRouter);

export default router;
