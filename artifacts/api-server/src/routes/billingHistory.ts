import { getAuth } from "@clerk/express";
import { Router, type IRouter, type RequestHandler } from "express";
import { getOrCreateClientAccount } from "../lib/accountService";
import { billingView } from "../lib/billingHistory";

const router: IRouter = Router();
const requireAccount: RequestHandler = async (req, res, next) => {
  const { userId } = getAuth(req);
  if (!userId) { res.status(401).json({ error: "Authentication required" }); return; }
  res.locals.account = await getOrCreateClientAccount(userId);
  next();
};

export const getBillingForAuthenticatedAccount: RequestHandler = async (_req, res) => {
  res.set("Cache-Control", "private, no-store").json(await billingView(res.locals.account.id));
};

/** Old clients must not mistake retired operations for a payment/cancellation. */
export const retiredBillingAction: RequestHandler = (_req, res) => {
  res.status(410).set("Cache-Control", "no-store").json({
    error: "Hosted billing has been removed. No purchase or cancellation was made. Purchases are disabled in this build.",
  });
};
router.get("/billing", requireAccount, getBillingForAuthenticatedAccount);
router.post(["/billing/checkout", "/billing/cancel"], requireAccount, retiredBillingAction);
export default router;
