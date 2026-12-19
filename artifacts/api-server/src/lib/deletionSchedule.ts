/** A ceiling for eligible notebook data after confirmed closure, not lease expiry. */
export const DELETION_WINDOW_DAYS = 30;
export const DELETION_WINDOW_MS = DELETION_WINDOW_DAYS * 24 * 60 * 60 * 1000;
export const SIGNED_LINK_DRAIN_MS = 10 * 60 * 1000;

export function deletionDueAt(confirmedClosure: Date | string): Date {
  const start = new Date(confirmedClosure).getTime();
  if (!Number.isFinite(start)) throw new Error("A valid confirmed closure date is required.");
  return new Date(start + DELETION_WINDOW_MS);
}

export function deletionStage(
  request: { status: string; createdAt: Date | string; processingAt?: Date | string | null },
  now = Date.now(),
): "waiting" | "prepare" | "erase" | "exception" | "completed" {
  if (request.status === "completed") return "completed";
  if (!["requested", "processing"].includes(request.status)) return "exception";
  const due = deletionDueAt(request.createdAt).getTime();
  if (!Number.isFinite(now)) throw new Error("Invalid workflow clock.");
  // A future closure or malformed drain timestamp must never accelerate erasure.
  if (new Date(request.createdAt).getTime() > now) return "waiting";
  if (request.status === "requested") return now >= due - SIGNED_LINK_DRAIN_MS ? "prepare" : "waiting";
  const frozen = request.processingAt ? new Date(request.processingAt).getTime() : NaN;
  return Number.isFinite(frozen) && frozen <= now && now >= due &&
    now - frozen >= SIGNED_LINK_DRAIN_MS ? "erase" : "waiting";
}
