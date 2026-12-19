import { test } from "node:test";
import assert from "node:assert/strict";
import { originAllowed } from "./httpSecurity";

test("production CORS permits only same-origin or explicitly configured origins", () => {
  assert.equal(originAllowed("https://app.example.com", "https://api.example.com", ["https://app.example.com"], true), true);
  assert.equal(originAllowed("https://api.example.com", "https://api.example.com", [], true), true);
  for (const origin of ["https://evil.example", "null", "file:///", "https://test.replit.dev", "https://app.example.com.evil.test"]) {
    assert.equal(originAllowed(origin, "https://api.example.com", ["https://app.example.com"], true), false);
  }
});
test("development permits Expo previews without allowing lookalike domains", () => {
  assert.equal(originAllowed("https://app.expo.pike.replit.dev", "", [], false), true);
  assert.equal(originAllowed("http://localhost:19606", "", [], false), true);
  assert.equal(originAllowed("https://replit.dev.evil.example", "", [], false), false);
});
