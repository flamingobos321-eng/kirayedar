export const LINK_DRAIN_MS = 10 * 60 * 1000;
export function assertDeletionAllowed(role: string, ownerCount: number) {
  if (role === "owner" && ownerCount <= 1) throw new Error("The sole app owner must transfer ownership before requesting deletion.");
}
export function billingIsTerminated(status: string | null | undefined) {
  return status === "canceled" || status === "expired";
}
