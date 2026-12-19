import { test } from "node:test";
import assert from "node:assert/strict";
import { deletionDueAt, deletionStage, DELETION_WINDOW_MS, SIGNED_LINK_DRAIN_MS } from "./deletionSchedule";

test("thirty days uses exact UTC time across month and daylight-saving boundaries", () => {
  assert.equal(deletionDueAt("2026-02-15T12:00:00Z").toISOString(), "2026-03-17T12:00:00.000Z");
  assert.throws(() => deletionDueAt("invalid"));
});
test("closure, signed-link drain and due date are separate prerequisites", () => {
  const createdAt = new Date("2026-01-01T00:00:00Z");
  const due = createdAt.getTime() + DELETION_WINDOW_MS;
  assert.equal(deletionStage({ status: "requested", createdAt }, due - SIGNED_LINK_DRAIN_MS - 1), "waiting");
  assert.equal(deletionStage({ status: "requested", createdAt }, due - SIGNED_LINK_DRAIN_MS), "prepare");
  const ready = { status: "processing", createdAt, processingAt: new Date(due - SIGNED_LINK_DRAIN_MS) };
  assert.equal(deletionStage(ready, due - 1), "waiting");
  assert.equal(deletionStage(ready, due), "erase");
  assert.equal(deletionStage({ ...ready, processingAt: new Date(due) }, due), "waiting");
  assert.equal(deletionStage({ ...ready, processingAt: "invalid" }, due), "waiting");
  assert.equal(deletionStage({ ...ready, processingAt: new Date(due + 1) }, due), "waiting");
});
test("holds, financial exceptions and completed requests never auto-erase", () => {
  for (const status of ["hold", "financial_review", "unknown"]) {
    assert.equal(deletionStage({ status, createdAt: "2020-01-01" }), "exception");
  }
  assert.equal(deletionStage({ status: "completed", createdAt: "2020-01-01" }), "completed");
  assert.equal(deletionStage({ status: "requested", createdAt: "2100-01-01" }), "waiting");
});
