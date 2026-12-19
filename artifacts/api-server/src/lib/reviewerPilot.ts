import { Router, type RequestHandler } from "express";
import rateLimit from "express-rate-limit";
import { CreateReviewerPilotTicketBody } from "@workspace/api-zod";

type Environment = Record<string, string | undefined>;
export type PilotIdentity = {
  id: string;
  verifiedEmail: boolean;
  passwordEnabled: boolean;
  syntheticOnly: boolean;
  reviewerPilot: boolean;
  role: string;
  active: boolean;
};
export type PilotDependencies = {
  environment: () => Environment;
  identity: (id: string) => Promise<PilotIdentity>;
  verifyPassword: (id: string, password: string) => Promise<boolean>;
  ticket: (id: string, seconds: number) => Promise<string>;
};

// This pilot cannot be activated in a release, even by accidentally carrying
// over its development flag. No dashboard settings or customer auth changes.
export function reviewerPilotEnabled(env: Environment): boolean {
  return env.NODE_ENV === "development" &&
    !env.REPLIT_DEPLOYMENT &&
    env.CLERK_SECRET_KEY?.startsWith("sk_test_") === true &&
    env.REVIEWER_PILOT_ENABLED === "true" &&
    Boolean(env.REVIEWER_PILOT_USER_ID && env.REVIEWER_PILOT_USERNAME);
}

function eligible(user: PilotIdentity, id: string) {
  return user.id === id && user.verifiedEmail && user.passwordEnabled &&
    user.syntheticOnly && user.reviewerPilot && user.role === "landlord" && user.active;
}

export function createReviewerPilotRouter(deps: PilotDependencies) {
  const router = Router();
  router.use((_req, res, next) => {
    res.set("Cache-Control", "no-store").set("Pragma", "no-cache");
    if (!reviewerPilotEnabled(deps.environment())) {
      res.status(404).json({ error: "Not found." }); return;
    }
    next();
  });
  router.get("/", (_req, res) => { res.json({ available: true }); });
  // Per-IP plus a global target-account budget: rotating source IPs cannot
  // multiply password attempts against the sole configured reviewer.
  const limiter = (global: boolean) => rateLimit({
    windowMs: 15 * 60_000, limit: global ? 20 : 5,
    ...(global ? { keyGenerator: () => "reviewer-pilot-account" } : {}),
    standardHeaders: "draft-8", legacyHeaders: false,
    message: { error: "Too many sign-in attempts. Try again later." },
  });
  const signIn: RequestHandler = async (req, res) => {
    const input = CreateReviewerPilotTicketBody.safeParse(req.body);
    // Reject unknown properties, including attempts to select another user.
    if (!input.success || Object.keys(req.body).some(k => !["username", "password"].includes(k))) {
      res.status(400).json({ error: "Invalid sign-in details." }); return;
    }
    const env = deps.environment();
    if (input.data.username.trim().toLowerCase() !== env.REVIEWER_PILOT_USERNAME?.trim().toLowerCase()) {
      res.status(401).json({ error: "Invalid sign-in details." }); return;
    }
    try {
      const id = env.REVIEWER_PILOT_USER_ID!;
      const user = await deps.identity(id);
      if (!eligible(user, id)) {
        res.status(503).json({ error: "Reviewer access is unavailable." }); return;
      }
      if (!await deps.verifyPassword(id, input.data.password)) {
        res.status(401).json({ error: "Invalid sign-in details." }); return;
      }
      if (!eligible(await deps.identity(id), id)) {
        res.status(503).json({ error: "Reviewer access is unavailable." }); return;
      }
      const ticket = await deps.ticket(id, 60);
      if (!ticket) throw new Error("No ticket issued.");
      res.json({ ticket, expiresInSeconds: 60 });
    } catch {
      // Never reflect provider errors: they can contain request credentials.
      res.status(503).json({ error: "Reviewer access is unavailable." });
    }
  };
  router.post("/ticket", limiter(false), limiter(true), signIn);
  return router;
}
