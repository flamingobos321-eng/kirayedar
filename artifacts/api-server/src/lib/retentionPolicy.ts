export type ReviewDecision = "legal_hold" | "release_hold" | "no_retention_required" | "financial_review";
export type ReviewDetails = { reason?: string; reviewAt?: string; tenancyResolution?: string; holdScope?: string; holdReleaseCriteria?: string };

export function tenancyIsActive(moveOutDate: string | null | undefined, today = new Date().toISOString().slice(0, 10)) {
  if (!moveOutDate || !/^\d{4}-\d{2}-\d{2}$/.test(moveOutDate)) return true;
  const date = new Date(`${moveOutDate}T00:00:00Z`);
  return !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== moveOutDate || moveOutDate > today;
}

export function validateReview(decision: ReviewDecision, details: ReviewDetails, status: string, activeCount: number) {
  const reason = details.reason?.trim() ?? "";
  if (reason.length < 20 || reason.length > 1000) throw new Error("Document a reason/legal basis or release decision (20–1000 characters). Do not include identity document numbers.");
  if (status === "processing" && decision !== "no_retention_required" && decision !== "financial_review") throw new Error("Erasure has started; legal holds cannot be changed.");
  if (decision === "legal_hold" && (!details.reviewAt || !Number.isFinite(Date.parse(details.reviewAt)) || Date.parse(details.reviewAt) <= Date.now())) {
    throw new Error("A legal hold requires a future review date.");
  }
  if (decision === "release_hold" && status !== "hold") throw new Error("Only an existing hold can be released.");
  if (decision === "financial_review" && (status === "hold" || !details.reviewAt || !Number.isFinite(Date.parse(details.reviewAt)) || Date.parse(details.reviewAt) <= Date.now())) {
    throw new Error("Release an existing legal hold first. Financial review requires a documented future review date.");
  }
  if (decision === "legal_hold" && ((details.holdScope?.trim().length ?? 0) < 20 || (details.holdReleaseCriteria?.trim().length ?? 0) < 20)) {
    throw new Error("Document hold scope/categories, minimum data covered and release criteria (at least 20 characters each).");
  }
  if (decision === "no_retention_required" && status === "hold") throw new Error("Document and release the legal hold before approving erasure.");
  if (decision === "no_retention_required" && activeCount > 0 && (details.tenancyResolution?.trim().length ?? 0) < 20) {
    throw new Error("Active or unconfirmed tenancies require a documented secure handover or lawful no-retention resolution before erasure.");
  }
}
