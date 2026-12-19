import { test } from "node:test";
import assert from "node:assert/strict";

test("password signup sends only supported credentials and display metadata", async () => {
  const { signupPayload } = await import(new URL("../../artifacts/my-kirayedaar/lib/signupPayload.ts", import.meta.url).href);
  for (const name of ["Asha", "Asha Devi Sharma"]) {
    const payload = signupPayload(`  ${name}  `, " person@example.test ", "example-password");
    assert.deepEqual(payload, {
      emailAddress: "person@example.test",
      password: "example-password",
      unsafeMetadata: { displayName: name },
    });
    assert.equal("firstName" in payload, false);
    assert.equal("lastName" in payload, false);
    assert.equal("first_name" in payload, false);
    assert.equal("last_name" in payload, false);
  }
});
