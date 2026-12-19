#!/usr/bin/env node
// Read-only configuration check. Never connects to a database, storage or provider.
// A successful configuration check is NOT production/recovery/legal clearance.
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const checks = [];
function check(name, ok, action) {
  checks.push({ name, status: ok ? "configured" : "blocked", ...(ok ? {} : { action }) });
}
function productionOrigin(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password &&
      url.pathname === "/" && !url.search && !url.hash &&
      !/(^|\.)(localhost|local|internal|replit\.dev|example\.com)$/.test(url.hostname) &&
      !/^[\d.]+$/.test(url.hostname) && !url.hostname.includes(":");
  } catch { return false; }
}
function location(value) {
  if (!value) return null;
  const parts = value.replace(/^\/+/, "").split("/");
  return parts.length > 1 && parts.every(part => part && part !== "." && part !== "..")
    ? parts : null;
}

const env = process.env;
check("production_execution_context", env.NODE_ENV === "production",
  "This invocation is not a production-context configuration check.");
for (const key of ["DATABASE_URL", "CLERK_PUBLISHABLE_KEY", "CLERK_SECRET_KEY", "APP_OWNER_EMAIL"]) {
  check(key, Boolean(env[key]?.trim()),
    key.startsWith("CLERK_")
      ? "Use Replit-managed production authentication; do not copy development credentials."
      : "Configure this in the production environment; do not copy demo records.");
}
check("production_public_origin", productionOrigin(env.BILLING_PUBLIC_URL),
  "Set BILLING_PUBLIC_URL to the actual published HTTPS origin, without /api.");
const privateLocation = location(env.PRIVATE_OBJECT_DIR);
const ledgerLocation = location(env.DELETION_LEDGER_DIR);
check("private_document_location", Boolean(privateLocation),
  "Configure the production private document location through App Storage.");
check("independent_recovery_ledger", Boolean(privateLocation && ledgerLocation &&
  privateLocation[0] !== ledgerLocation[0]),
  "Configure DELETION_LEDGER_DIR in a separate private bucket outside the document/database restore set.");
check("explicit_recovery_lock", env.RECOVERY_LOCKED !== "true",
  "Recovery is explicitly locked. Only the authorised recovery procedure may clear it.");
const origins = (env.CORS_ALLOWED_ORIGINS || "").split(",").map(value => value.trim()).filter(Boolean);
check("browser_origin_allowlist", origins.every(productionOrigin),
  "Use exact, approved production HTTPS origins only; no wildcard or development hosts.");

try {
  const config = JSON.parse(fs.readFileSync(path.join(root,
    "artifacts/api-server/src/config/financial-retention.json"), "utf8"));
  check("unapproved_financial_automation_disabled",
    config.automaticDeletionEnabled === false && config.selectiveArchiveEnabled === false &&
      config.afterClosureAccess === "app_owner_review_only",
    "Keep unapproved financial automation disabled and post-closure access restricted.");
} catch {
  check("financial_configuration_readable", false, "Repair the financial retention configuration.");
}

const report = {
  purpose: "Read-only configuration inventory, not release approval",
  secretValuesIncluded: false,
  checks,
  evidenceStillRequired: [
    "Production Clerk accounts are separate; confirm owner onboarding in production.",
    "Independent recovery control/report must verify this exact production database. Environment presence is not clearance.",
    "Provider-specific backup expiry, historical erasure coverage and recovery evidence remain required.",
    "Category-specific financial fields, periods, start events and legal bases still require adviser approval.",
    "Native store products, direct expo-iap verification and purchase/restore acceptance are not configured by this check.",
    "A signed mobile build and store-required testing/review remain separate release requirements.",
  ],
};
console.log(JSON.stringify(report, null, 2));
process.exitCode = checks.some(result => result.status === "blocked") ? 1 : 0;
