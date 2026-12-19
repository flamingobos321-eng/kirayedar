import { createHash } from "node:crypto";
import { z } from "zod";

const reference = z.string().min(1).max(512);
export const erasureIntentSchema = z.object({
  version: z.union([z.literal(1), z.literal(2)]),
  kind: z.enum(["erase_account", "erase_document", "erase_tenant"]),
  requestId: z.uuid(),
  accountId: reference,
  authorisedAt: z.iso.datetime(),
  objectPaths: z.array(reference).max(10000),
  tenantId: z.uuid().optional(),
  // v2 binds immutable database document IDs to each storage path. v1 remains
  // readable for historical journals, but cannot prove a restored tenant scope.
  documentBindings: z.array(z.object({
    documentId: reference, objectPath: reference, tenantIds: z.array(z.uuid()).max(10000),
  }).strict()).max(10000).optional(),
}).strict().superRefine((value, context) => {
  if ((value.kind === "erase_tenant") !== Boolean(value.tenantId)) context.addIssue({ code: "custom", message: "Tenant erasure requires exactly its tenant binding." });
  if (value.kind === "erase_document" && value.objectPaths.length !== 1) context.addIssue({ code: "custom", message: "Document erasure requires exactly one private object." });
  if (value.version === 2) {
    const bindings = value.documentBindings;
    if (!bindings || bindings.length !== value.objectPaths.length) {
      context.addIssue({ code: "custom", message: "Version 2 requires an exact immutable document ID/path binding for every authorised object." });
      return;
    }
    const ids = bindings.map(binding => binding.documentId);
    const paths = bindings.map(binding => binding.objectPath);
    if (new Set(ids).size !== ids.length || new Set(paths).size !== paths.length ||
        new Set(value.objectPaths).size !== value.objectPaths.length ||
        paths.some(path => !value.objectPaths.includes(path)) ||
        value.objectPaths.some(path => !paths.includes(path)) ||
        bindings.some(binding => new Set(binding.tenantIds).size !== binding.tenantIds.length ||
          (value.kind === "erase_tenant" && (binding.tenantIds.length !== 1 || binding.tenantIds[0] !== value.tenantId)))) {
      context.addIssue({ code: "custom", message: "Document bindings must uniquely match the complete authorised object-path set." });
    }
  } else if (value.documentBindings !== undefined) {
    context.addIssue({ code: "custom", message: "Legacy version 1 intents cannot include unverified document bindings." });
  }
});
export type ErasureIntent = z.infer<typeof erasureIntentSchema>;
export function canonicalErasureIntent(input: ErasureIntent): ErasureIntent {
  // Validate before normalizing; missing authorization must never be filled in
  // from defaults (even an apparently empty file scope).
  const intent = erasureIntentSchema.parse(input);
  return {
    ...intent,
    objectPaths: [...intent.objectPaths].sort(),
    ...(intent.version === 2 ? { documentBindings: [...intent.documentBindings!]
      .map(binding => ({ ...binding, tenantIds: [...binding.tenantIds].sort() }))
      .sort((a, b) => a.documentId.localeCompare(b.documentId)) } : {}),
  };
}

export const recoveryControlSchema = z.discriminatedUnion("state", [
  z.object({ state: z.literal("locked"), epoch: z.uuid(), lockedAt: z.iso.datetime(), approvalRef: reference }).strict(),
  z.object({ state: z.literal("open"), epoch: z.uuid(), reportSha256: z.string().regex(/^[a-f0-9]{64}$/), approvalRef: reference }).strict(),
]);
export type RecoveryControl = z.infer<typeof recoveryControlSchema>;
export const recoveryReportSchema = z.object({
  version: z.literal(1), epoch: z.uuid(), ledgerSha256: z.string().regex(/^[a-f0-9]{64}$/),
  verifiedIntents: z.number().int().nonnegative(), verifiedAt: z.iso.datetime(),
  state: z.literal("verified_not_open"), targetFingerprint: z.string().regex(/^[a-f0-9]{64}$/),
  approvalRef: reference,
}).strict();
export function isDevelopmentPreview() {
  return process.env.NODE_ENV === "development" && process.env.REPLIT_DEPLOYMENT !== "1";
}
export function digest(value: unknown) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}
export function canonicalIntents(entries: ErasureIntent[]) {
  const sorted = entries.map(canonicalErasureIntent).sort((a, b) => a.requestId.localeCompare(b.requestId));
  if (new Set(sorted.map(e => e.requestId)).size !== sorted.length) throw new Error("Duplicate ledger entry.");
  return sorted;
}

export interface RecoveryAdapter {
  readControl(): Promise<RecoveryControl>;
  readIntents(): Promise<ErasureIntent[]>;
  replay(intent: ErasureIntent): Promise<void>;
  verify(intent: ErasureIntent): Promise<void>;
}
/** Does not unlock. A separate, explicit operator approval must verify again. */
export async function rehearseRecovery(adapter: RecoveryAdapter, expectedDigest: string, now = Date.now()) {
  const control = recoveryControlSchema.parse(await adapter.readControl());
  if (control.state !== "locked" || now - Date.parse(control.lockedAt) < 600_000) {
    throw new Error("Recovery must be locked and existing signed links drained for at least ten minutes.");
  }
  const entries = canonicalIntents(await adapter.readIntents());
  if (!/^[a-f0-9]{64}$/.test(expectedDigest) || digest(entries) !== expectedDigest) throw new Error("Out-of-band ledger digest mismatch.");
  for (const entry of entries) {
    await adapter.replay(entry);
    await adapter.verify(entry);
  }
  const finalControl = recoveryControlSchema.parse(await adapter.readControl());
  if (JSON.stringify(finalControl) !== JSON.stringify(control) ||
      digest(canonicalIntents(await adapter.readIntents())) !== expectedDigest) {
    throw new Error("Recovery control or erasure journal changed; stay locked and repeat.");
  }
  return { version: 1 as const, epoch: control.epoch, ledgerSha256: expectedDigest,
    verifiedIntents: entries.length, verifiedAt: new Date(now).toISOString(), state: "verified_not_open" as const };
}
