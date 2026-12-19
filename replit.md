# My Kiraydar

A native tenant-management app for landlords and property managers in India.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm --filter @workspace/my-kirayedaar run dev` — public marketing page plus Expo preview in one managed service; browser requests show the website and native requests pass through to Metro
- `node --test artifacts/my-kirayedaar/scripts/landing-page.test.cjs artifacts/my-kirayedaar/scripts/release-safety.test.cjs` — credential-free website, manifest, preview proxy and static-serving regression checks
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL`, Clerk keys, and `APP_OWNER_EMAIL` for the owner role

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (ESM bundle)

## Where things live

- `artifacts/my-kirayedaar` — Expo mobile app
- `artifacts/api-server` — shared Express API service
- `lib/api-spec/openapi.yaml` — shared API contract
- `lib/db/src/schema` — shared database schema
- `artifacts/my-kirayedaar/state/tenants.tsx` — per-account local document-file references

## Architecture decisions

- The mobile app is the primary product surface; do not replace it with a web-only product.
- The public website is marketing only. Keep pricing aligned with the catalog, link visitors to the explicit Expo Go preview, and do not add store badges or download URLs until verified. Do not auto-redirect mobile website visitors.
- Clerk authenticates each landlord; the API binds every tenant record to that Clerk user ID and enforces package limits server-side.
- Password signup stores the trimmed full name in Clerk `unsafeMetadata.displayName`, not optional Clerk first/last-name fields. New accounts prefer canonical Clerk names, then a nonempty display name of at most 200 characters, then the email prefix. Metadata is display-only and never changes existing names, roles, or paid access.
- The owner role is assigned only by matching the server-side `APP_OWNER_EMAIL`; admin routes must keep checking that role on the server.
- Identity document handling must remain private; never expose KYC files through public URLs.

## Product

Landlords track tenant move-in/agreement dates, rent, deposits, agreement copies and KYC documents. Current pricing: Free for 1 tenant; Basic ₹10 per tenant place/month or ₹120/year; Plus ₹99/month or ₹999/year for 10 tenants; Portfolio ₹249/month or ₹2,499/year for 30 tenants. Keep existing legacy subscriptions intact.

## User preferences

- The user requested the app name in Hinglish: My Kiraydar.
- The user wants the product to be handled through a mobile app rather than a website.

## Gotchas

- Tenant records and document metadata sync privately per account. Paid packages can upload files to private App Storage; downloads require account ownership and short-lived signed links. Files marked Local only are not cloud-backed.
- Use synthetic KYC files for testing. Production collection requires an approved privacy/retention policy and consent.
- Purchases are disabled in the current app. Use direct Apple/Google native purchases with `expo-iap` when the separately developed store billing implementation is merged and verified. Do not add RevenueCat or Whop back.
- The owner can pause/unpause client accounts and assign complimentary packages to clients without a billed subscription. Manual assignments never charge anyone. Existing records retain their financial/privacy safeguards.

## Billing setup and verification

- The user confirmed nobody has made a real Whop payment and requested complete removal of RevenueCat and Whop from the app. Their SDKs, hosted checkout, cancellation, provider API calls, event handlers and live reconciliation are removed. Do not restore them when merging older billing branches.
- `/api/billing` is read-only stored history, not live provider verification. It never returns old checkout/portal/receipt URLs. Retired purchase and cancellation requests return 410 and never claim a financial action succeeded.
- Stored history and verified paid-through deadlines are not deleted or extended. Existing account expiry and tenant-capacity enforcement remain in place. Adding tenants must never automatically increase charges.
- If a historical external membership or unresolved checkout exists, account deletion and recovery replay remain blocked for manual billing review; removing provider software is not termination evidence. Production recovery restrictions remain unchanged.
- Direct native billing must preserve the bundle/package identifier `com.vian.mykirayedar`, require real sandbox purchase/restore/renewal evidence, and remain disabled for live charges until approved.
- Credential-free retirement checks: `pnpm --filter @workspace/scripts exec tsx --test ../artifacts/api-server/src/lib/retiredBilling.test.ts ../artifacts/api-server/src/lib/httpSecurity.test.ts`. Database privacy/deletion checks require isolated synthetic fixtures.
- Run signup regression checks with `pnpm --filter @workspace/scripts exec tsx --test src/signupPayload.test.ts ../artifacts/api-server/src/lib/accountName.test.ts ../artifacts/api-server/src/lib/accountService.test.ts`. Provisioning checks use isolated synthetic development DB records and stub Clerk reads; no real Clerk users are created.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
