import { test } from "node:test";
import assert from "node:assert/strict";
import { tenancyIsActive, validateReview } from "./retentionPolicy";

const reason = "Documented case-specific lawful purpose and review decision.";
test("unknown, invalid and future move-outs remain protected, irrespective of lease expiry", () => {
  for (const value of ["", undefined, null, "2026-02-30", "tomorrow", "2027-01-01"]) {
    assert.equal(tenancyIsActive(value, "2026-10-28"), true);
  }
  assert.equal(tenancyIsActive("2026-10-27", "2026-10-28"), false);
  assert.equal(tenancyIsActive("2026-10-28", "2026-10-28"), false);
});
test("holds require a reason and future review; a release requires an existing hold", () => {
  const future = new Date(Date.now() + 86400000).toISOString();
  assert.throws(() => validateReview("legal_hold", { reviewAt: future }, "requested", 1), /reason/);
  for (const reviewAt of [undefined, "invalid", "2000-01-01T00:00:00Z"]) {
    assert.throws(() => validateReview("legal_hold", { reason, reviewAt }, "requested", 1), /future review/);
  }
  assert.throws(() => validateReview("legal_hold", { reason, reviewAt: future }, "requested", 1), /scope/);
  assert.doesNotThrow(() => validateReview("legal_hold", { reason, reviewAt: future, holdScope: reason, holdReleaseCriteria: reason }, "requested", 1));
  assert.throws(() => validateReview("release_hold", { reason }, "requested", 0), /existing hold/);
  assert.doesNotThrow(() => validateReview("release_hold", { reason }, "hold", 1));
});
test("held records cannot be erased directly and active tenancies need a documented resolution", () => {
  assert.throws(() => validateReview("no_retention_required", { reason }, "hold", 0), /release/);
  assert.throws(() => validateReview("no_retention_required", { reason }, "requested", 1), /secure handover/);
  assert.doesNotThrow(() => validateReview("no_retention_required", { reason, tenancyResolution: reason }, "requested", 1));
  assert.throws(() => validateReview("legal_hold", { reason }, "processing", 0), /Erasure has started/);
});
