import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { z } from "zod";
import { BillingError } from "./billingError";
import { apiErrorHandler } from "./httpSecurity";

test("HTTP domain ownership/review errors preserve safe statuses; invalid input and internals remain sanitised", async () => {
  const app = express();
  for (const status of [403, 404, 409, 503]) app.get(`/domain/${status}`, () => { throw new BillingError("Safe synthetic domain message.", status); });
  app.get("/validation", () => { z.object({ required: z.literal(true) }).parse({ required: "synthetic-private-input" }); });
  app.get("/internal", () => { throw new Error("synthetic private path/SQL"); });
  app.use(apiErrorHandler);
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.on("listening", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const base = `http://127.0.0.1:${address.port}`;
  try {
    for (const status of [403, 404, 409, 503]) {
      const response = await fetch(`${base}/domain/${status}`);
      assert.equal(response.status, status);
      assert.deepEqual(await response.json(), { error: "Safe synthetic domain message." });
    }
    const invalid = await fetch(`${base}/validation`);
    assert.equal(invalid.status, 400);
    assert.deepEqual(await invalid.json(), { error: "Invalid request data." });
    const internal = await fetch(`${base}/internal`);
    assert.equal(internal.status, 500);
    assert.deepEqual(await internal.json(), { error: "Something went wrong. Please try again." });
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});
