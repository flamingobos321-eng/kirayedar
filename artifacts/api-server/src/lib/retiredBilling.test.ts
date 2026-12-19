import { test } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { retiredBillingAction } from "../routes/billingHistory";

test("old purchase and cancellation requests never succeed or return payment links", async () => {
  const app = express();
  // Only the terminal response is exercised; no account, provider or DB access.
  app.post(["/billing/checkout", "/billing/cancel"], retiredBillingAction);
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  const address = server.address();
  assert.ok(address && typeof address === "object");
  try {
    for (const route of ["checkout", "cancel"]) {
      const response = await fetch(`http://127.0.0.1:${address.port}/billing/${route}`, { method: "POST" });
      assert.equal(response.status, 410);
      assert.match(response.headers.get("cache-control") ?? "", /no-store/);
      const body = await response.json() as Record<string, unknown>;
      assert.match(String(body.error), /No purchase or cancellation was made/);
      assert.equal(body.purchaseUrl, undefined);
    }
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});
