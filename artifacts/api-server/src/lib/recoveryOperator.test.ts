import test from "node:test";
import assert from "node:assert/strict";
import { operatorAuthorized } from "./recoveryOperator";

const token = "a".repeat(64); // Synthetic test input only; never a usable credential.
const production = {
  NODE_ENV: "production", REPLIT_DEPLOYMENT: "1", RECOVERY_OPERATOR_TOKEN: token,
};

test("recovery authorization is disabled outside published production", () => {
  assert.equal(operatorAuthorized(`Bearer ${token}`, {}), false);
  assert.equal(operatorAuthorized(`Bearer ${token}`, { ...production, REPLIT_DEPLOYMENT: "0" }), false);
  assert.equal(operatorAuthorized(`Bearer ${token}`, { ...production, NODE_ENV: "development" }), false);
  assert.equal(operatorAuthorized(`Bearer ${token}`, { ...production, RECOVERY_OPERATOR_TOKEN: "" }), false);
  assert.equal(operatorAuthorized(`Bearer ${token}`, { ...production, RECOVERY_OPERATOR_TOKEN: "short" }), false);
});

test("only the exact dedicated bearer credential is accepted", () => {
  assert.equal(operatorAuthorized(`Bearer ${token}`, production), true);
  for (const presented of [
    undefined, token, `Basic ${token}`, `Bearer ${token.slice(1)}`,
    `Bearer ${"b".repeat(64)}`, `Bearer ${token} `,
    `Bearer ${"b".repeat(513)}`,
  ]) assert.equal(operatorAuthorized(presented, production), false);
});
