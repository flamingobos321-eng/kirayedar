import { Storage } from "@google-cloud/storage";

// Replit-managed sidecar authentication; never replace with embedded credentials.
export const storageSidecar = "http://127.0.0.1:1106";
export const managedStorage = new Storage({
  credentials: {
    audience: "replit", subject_token_type: "access_token", token_url: `${storageSidecar}/token`,
    type: "external_account", credential_source: { url: `${storageSidecar}/credential`, format: { type: "json", subject_token_field_name: "access_token" } },
    universe_domain: "googleapis.com",
  }, projectId: "",
});

export function storageLocation(path: string) {
  const [bucketName, ...parts] = path.replace(/^\/+/, "").split("/");
  if (!bucketName || !parts.length || parts.some(p => !p || p === "." || p === "..")) throw new Error("Invalid storage location.");
  return { bucketName, objectName: parts.join("/") };
}

export function assertPrivateDocumentPath(path: string) {
  const root = process.env.PRIVATE_OBJECT_DIR?.replace(/^\/+|\/+$/g, "");
  const normalized = path.replace(/^\/+/, "");
  if (!root || !normalized.startsWith(`${root}/kyc/`)) throw new Error("Invalid private document location.");
  storageLocation(path);
}
