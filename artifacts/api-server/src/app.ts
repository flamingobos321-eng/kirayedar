import express, { type Express } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import { clerkMiddleware, getAuth } from "@clerk/express";
import { rateLimit, ipKeyGenerator } from "express-rate-limit";
import { apiErrorHandler, securityHeaders } from "./lib/httpSecurity";
import { publishableKeyFromHost } from "@clerk/shared/keys";
import router from "./routes";
import { logger } from "./lib/logger";
import { erasedAccountGate } from "./lib/recoveryAccess";
import {
  CLERK_PROXY_PATH,
  clerkProxyMiddleware,
  getClerkProxyHost,
} from "./middlewares/clerkProxyMiddleware";

const app: Express = express();
app.disable("x-powered-by");
app.set("trust proxy", 1);

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
// Infrastructure liveness is deliberately separate from customer readiness.
// Return only a constant: no database/storage/auth calls, secrets or user data.
// Ordinary availability is independent of optional custom recovery reports.
// Authenticated data still passes the erased-account and route-level guards.
app.get("/api/startupz", (_req, res) => {
  res.set({
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
  }).json({ status: "alive" });
});
// Do not put an optional backup-clearance workflow in front of authentication.
// The custom recovery operator HTTP surface is deliberately not published.
// Destructive recovery utilities retain their own locks and review safeguards.
app.use(CLERK_PROXY_PATH, clerkProxyMiddleware());
app.use(securityHeaders);
app.use(cors({ credentials: true, origin: true }));
app.use(express.json({ limit: "64kb", inflate: false }));
app.use(express.urlencoded({ extended: false, limit: "16kb", parameterLimit: 50, inflate: false }));

app.use(
  clerkMiddleware((req) => ({
    publishableKey: publishableKeyFromHost(
      getClerkProxyHost(req) ?? "",
      process.env.CLERK_PUBLISHABLE_KEY,
    ),
  })),
);

app.use("/api", rateLimit({
  windowMs: 60_000, limit: 240, standardHeaders: "draft-8", legacyHeaders: false,
  keyGenerator: req => getAuth(req).userId ?? ipKeyGenerator(req.ip ?? "unknown"),
  message: { error: "Too many requests. Please wait a minute and try again." },
}));
app.use("/api", erasedAccountGate, router);
app.use("/api", (_req, res) => { res.status(404).json({ error: "Not found." }); });
app.use(apiErrorHandler);

export default app;
