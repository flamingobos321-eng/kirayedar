import type { RequestHandler } from "express";
import { assertAccountNotErased, assertRecoveryCleared } from "./recoveryLedger";
import { getAuth } from "@clerk/express";
import { isDevelopmentPreview } from "./recoveryPolicy";

export async function assertRecoveryWorkAllowed() {
  if (process.env.RECOVERY_LOCKED === "true") throw new Error("Explicit recovery lock.");
  if (!isDevelopmentPreview()) await assertRecoveryCleared();
}

export const recoveryAccessGate: RequestHandler = async (_req, res, next) => {
  // Optional destructive recovery/deletion work only, never ordinary launch.
  try {
    await assertRecoveryWorkAllowed();
    next();
  } catch {
    res.set("Cache-Control", "no-store").set("Retry-After", "60")
      .status(503).json({ error: "Service is restricted for recovery verification. Please retry later." });
  }
};

export const deletionExecutionGate: RequestHandler = (req, res, next) => {
  if (["no_retention_required", "approve_erasure"].includes(req.body?.decision)) {
    return recoveryAccessGate(req, res, next);
  }
  return next();
};

export const erasedAccountGate: RequestHandler = async (req, res, next) => {
  const { userId } = getAuth(req);
  if (!userId) { next(); return; }
  try { await assertAccountNotErased(userId); next(); }
  catch {
    res.set("Cache-Control", "no-store").status(503)
      .json({ error: "Account access is unavailable pending erasure/recovery verification." });
  }
};
