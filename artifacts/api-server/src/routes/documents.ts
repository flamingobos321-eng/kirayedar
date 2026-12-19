import { Router, type IRouter } from "express";
import { getAuth } from "@clerk/express";
import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { UploadTenantDocumentBody, GetTenantDocumentParams } from "@workspace/api-zod";
import { db, privateDocumentsTable, type ClientAccount } from "@workspace/db";
import { getOrCreateClientAccount } from "../lib/accountService";
import { packageFeatures } from "../lib/packageCatalog";
import { privateUrl, privateFileMetadata } from "../lib/privateStorage";
import { recordConsent } from "../lib/tenantPrivacyService";

const router: IRouter = Router();
router.use("/documents", async (req, res, next) => {
  const { userId } = getAuth(req);
  if (!userId) { res.status(401).json({ error: "Authentication required" }); return; }
  res.locals.account = await getOrCreateClientAccount(userId);
  next();
});
router.post("/documents/upload", async (req, res) => {
  const account = res.locals.account as ClientAccount;
  if (account.subscriptionStatus !== "active" || !packageFeatures(account.planId).canDocuments) {
    res.status(403).json({ error: "Document storage requires an active Basic, Plus or Portfolio package." }); return;
  }
  const parsed = UploadTenantDocumentBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Choose a PDF, JPEG, PNG or WebP file, up to 10 MB." }); return; }
  const root = process.env.PRIVATE_OBJECT_DIR;
  if (!root) { res.status(503).json({ error: "Private document storage is not configured." }); return; }
  const documentId = randomUUID();
  const objectPath = `${root.replace(/\/$/, "")}/kyc/${documentId}`;
  try {
    await db.insert(privateDocumentsTable).values({ id: documentId, clientId: account.id, objectPath,
      name: parsed.data.name, contentType: parsed.data.contentType, size: parsed.data.size });
    await recordConsent(account.id, documentId, parsed.data.consent, parsed.data.kind);
    const uploadUrl = await privateUrl(objectPath, "PUT", 300);
    res.json({ documentId, uploadUrl });
  } catch { res.status(503).json({ error: "Could not start the upload. Please retry." }); }
});
router.get("/documents/:id", async (req, res) => {
  const params = GetTenantDocumentParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: "Invalid document." }); return; }
  const account = res.locals.account as ClientAccount;
  // Existing documents remain readable after downgrade: do not hold KYC hostage.
  if (account.subscriptionStatus !== "active") { res.status(403).json({ error: "Account access is paused. Use the approved deletion handover process." }); return; }
  const [doc] = await db.select().from(privateDocumentsTable).where(and(eq(privateDocumentsTable.id, params.data.id), eq(privateDocumentsTable.clientId, account.id)));
  if (!doc) { res.status(404).json({ error: "Document not found." }); return; }
  try {
    const metadata = await privateFileMetadata(doc.objectPath);
    if (Number(metadata.size) > 10485760 || metadata.contentType !== doc.contentType || Number(metadata.size) !== doc.size) {
      res.status(409).json({ error: "Uploaded file does not match its declared size or type." }); return;
    }
    res.set("Cache-Control", "no-store").json({ url: await privateUrl(doc.objectPath, "GET", 120) });
  } catch { res.status(409).json({ error: "The upload is incomplete or the file is unavailable. Please upload it again." }); }
});
export default router;
