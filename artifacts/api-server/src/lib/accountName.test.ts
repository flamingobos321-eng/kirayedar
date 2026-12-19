import { test } from "node:test";
import assert from "node:assert/strict";
import { accountDisplayName } from "./accountName";

test("canonical Clerk names take precedence over display metadata", () => {
  assert.equal(accountDisplayName({
    firstName: "Existing", lastName: "Name", unsafeMetadata: { displayName: "Changed" },
  }, "fallback@example.test"), "Existing Name");
  assert.equal(accountDisplayName({ firstName: "Solo" }, "fallback@example.test"), "Solo");
});

test("single-word and multi-word metadata names are trimmed and retained", () => {
  for (const name of ["Asha", "Asha Devi Sharma", "आशा शर्मा", "Asha  Devi"]) {
    assert.equal(accountDisplayName({ unsafeMetadata: { displayName: `  ${name}  ` } }, "fallback@example.test"), name);
  }
  assert.equal(accountDisplayName({ unsafeMetadata: { displayName: "x".repeat(200) } }, "fallback@example.test"), "x".repeat(200));
});

test("missing or malformed metadata safely falls back to the email name", () => {
  for (const metadata of [
    undefined, null, true, 3, "name", [], { displayName: null }, { displayName: [] },
    { displayName: {} }, { displayName: 42 }, { displayName: "" }, { displayName: " \n " },
    { displayName: "x".repeat(201) }, { role: "owner", planId: "twenty" },
  ]) {
    assert.equal(accountDisplayName({ unsafeMetadata: metadata }, "fallback@example.test"), "fallback");
  }
});
