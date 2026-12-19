import type { DocumentPickerAsset } from "expo-document-picker";
import { getTenantDocument, uploadTenantDocument, type DocumentConsentInput, type DocumentKind, type DocumentUploadInputContentType } from "@workspace/api-client-react";
import { Linking, Platform } from "react-native";

export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;
const ALLOWED: DocumentUploadInputContentType[] = ["application/pdf", "image/jpeg", "image/png", "image/webp"];

/** Use a real user-gesture click on web; the Expo picker dispatches a synthetic event. */
export function pickWebDocument(): Promise<DocumentPickerAsset | null> {
  return new Promise(resolve => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "application/pdf,image/jpeg,image/png,image/webp";
    input.style.display = "none";
    document.body.appendChild(input);
    const finish = (file?: globalThis.File) => {
      input.remove();
      resolve(file ? { name: file.name, size: file.size, lastModified: file.lastModified, mimeType: file.type, uri: URL.createObjectURL(file), file } : null);
    };
    input.onchange = () => finish(input.files?.[0]);
    input.oncancel = () => finish();
    input.click();
  });
}

function guessType(asset: DocumentPickerAsset): string {
  if (asset.mimeType) return asset.mimeType === "image/jpg" ? "image/jpeg" : asset.mimeType;
  const ext = asset.name.split(".").pop()?.toLowerCase();
  if (ext === "pdf") return "application/pdf";
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "png") return "image/png";
  if (ext === "webp") return "image/webp";
  return "";
}

export function validateDocument(asset: DocumentPickerAsset): { contentType: DocumentUploadInputContentType; size: number } | string {
  const contentType = guessType(asset) as DocumentUploadInputContentType;
  if (!ALLOWED.includes(contentType)) return "Only PDF, JPEG, PNG or WebP files can be uploaded.";
  const size = asset.size ?? asset.file?.size ?? 0;
  if (!size) return "Could not read this file's size. Try picking it again.";
  if (size > MAX_DOCUMENT_BYTES) return "This file is larger than 10 MB.";
  return { contentType, size };
}

/** Requests a private upload slot, then PUTs the real bytes straight to storage. */
export async function uploadDocumentFile(asset: DocumentPickerAsset, kind: DocumentKind, consent: DocumentConsentInput): Promise<string> {
  const checked = validateDocument(asset);
  if (typeof checked === "string") throw new Error(checked);
  const slot = await uploadTenantDocument({ name: asset.name.slice(0, 200), contentType: checked.contentType, size: checked.size, kind, consent });

  let response: { ok: boolean; status: number };
  if (Platform.OS === "web") {
    const body: Blob = asset.file ?? (await (await fetch(asset.uri)).blob());
    response = await fetch(slot.uploadUrl, { method: "PUT", headers: { "Content-Type": checked.contentType }, body });
  } else {
    const { File } = await import("expo-file-system");
    const { fetch: expoFetch } = await import("expo/fetch");
    const file = new File(asset.uri);
    response = await expoFetch(slot.uploadUrl, { method: "PUT", headers: { "Content-Type": checked.contentType }, body: file });
  }
  if (!response.ok) throw new Error(`Upload failed (${response.status}). Please try again.`);
  return slot.documentId;
}

export async function openCloudDocument(documentId: string): Promise<void> {
  const { url } = await getTenantDocument(documentId);
  if (Platform.OS === "web") {
    window.open(url, "_blank", "noopener");
    return;
  }
  await Linking.openURL(url);
}

/** Maps API failures to clear copy. Never hides the status behind a fallback. */
export function privacyErrorText(error: unknown, fallback: string): string {
  const status = error && typeof error === "object" && "status" in error ? Number((error as { status: unknown }).status) : 0;
  const raw = error && typeof error === "object" && "message" in error ? String((error as { message: unknown }).message) : "";
  if (status === 401) return "Your session has ended. Sign in again to continue.";
  if (status === 403) return "Access is restricted for this record. " + (raw || "");
  if (status === 409) return "This record changed or is under review. " + (raw || "Refresh and try again.");
  if (status === 503) return "This service is temporarily unavailable. Nothing was changed. Try again shortly.";
  return raw || fallback;
}
