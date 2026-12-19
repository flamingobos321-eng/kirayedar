import { tenantHasErasureIntent, tenantIsErased } from "./recoveryLedger";

export type TenantRecoveryState = "visible" | "pending" | "erased";

/** Fail closed whenever an independent replay marker protects this tenant. */
export async function tenantRecoveryState(tenantId: string): Promise<TenantRecoveryState> {
  if (await tenantIsErased(tenantId)) return "erased";
  if (await tenantHasErasureIntent(tenantId)) return "pending";
  return "visible";
}

export async function visibleTenantRecords<T extends { id: string }>(tenants: T[]): Promise<T[]> {
  const visible: T[] = [];
  for (const tenant of tenants) if (await tenantRecoveryState(tenant.id) === "visible") visible.push(tenant);
  return visible;
}
