import type { ErrorRequestHandler, RequestHandler } from "express";
import { BillingError } from "./billingError";
import { ZodError } from "zod";

export function originAllowed(origin: string, sameOrigin: string, configured: string[], production: boolean) {
  try {
    const parsed = new URL(origin);
    if (!["https:", "http:"].includes(parsed.protocol) || parsed.origin !== origin) return false;
    if (origin === sameOrigin || configured.includes(origin)) return true;
    return !production && (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1" || parsed.hostname.endsWith(".replit.dev"));
  } catch { return false; }
}

export const securityHeaders: RequestHandler = (req, res, next) => {
  res.set({
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Cache-Control": "private, no-store",
  });
  const origin = req.get("origin");
  const configured = (process.env.CORS_ALLOWED_ORIGINS ?? "").split(",").map(s => s.trim()).filter(Boolean);
  if (process.env.BILLING_PUBLIC_URL) {
    try { configured.push(new URL(process.env.BILLING_PUBLIC_URL).origin); } catch { /* Invalid URLs never grant access. */ }
  }
  if (origin && !originAllowed(origin, `${req.protocol}://${req.get("host")}`, configured, process.env.NODE_ENV === "production")) {
    res.status(403).json({ error: "This origin is not allowed." }); return;
  }
  next();
};

/** Never send SQL errors, internal paths, request bodies or stack traces to clients/logs. */
export const apiErrorHandler: ErrorRequestHandler = (error, req, res, next) => {
  if (res.headersSent) { next(error); return; }
  if (error instanceof BillingError && ((error.status >= 400 && error.status < 500) || error.status === 503)) {
    res.status(error.status).json({ error: error.message });
    return;
  }
  if (error instanceof ZodError) {
    res.status(400).json({ error: "Invalid request data." });
    return;
  }
  const status = error?.type === "entity.too.large" ? 413
    : error?.type === "encoding.unsupported" ? 415
    : error instanceof SyntaxError && error && "body" in error ? 400 : 500;
  if (status === 500) req.log?.error({ requestId: req.id }, "API request failed");
  res.status(status).json({ error: status === 413 ? "Request is too large."
    : status === 415 ? "Compressed request bodies are not supported."
    : status === 400 ? "Invalid JSON request."
    : "Something went wrong. Please try again." });
};
