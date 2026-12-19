import assert from "node:assert/strict";
import { test } from "node:test";
import { z } from "zod";
import {
  CreateTenantBody,
  UpdateTenantBody,
  UpdateTenantParams,
  SaveManagementRecordBody,
} from "@workspace/api-zod";

const tenant = {
  name: "Synthetic Tenant",
  phone: "",
  moveInDate: "2026-10-01",
  agreementDate: "2026-10-01",
  rent: 5000,
  deposit: 0,
  documents: [],
};
const tenantId = "05b1ac34-a965-46d5-aad3-b645ef254c73";

test("Zod 4 generated tenant schemas retain defaults, zero deposits and field stripping", () => {
  for (const schema of [CreateTenantBody, UpdateTenantBody]) {
    const parsed = schema.parse({ ...tenant, role: "owner", clientId: "another-account" });
    assert.equal(parsed.name, tenant.name);
    assert.equal(parsed.deposit, 0);
    assert.equal(parsed.rentDueDay, 1);
    assert.equal(parsed.leaseEndDate, "");
    assert.equal("role" in parsed, false);
    assert.equal("clientId" in parsed, false);
    assert.equal(schema.safeParse({ ...tenant, name: "" }).success, false);
    for (const value of ["5000", 1.5, -1, 0, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
      assert.equal(schema.safeParse({ ...tenant, rent: value }).success, false, String(value));
    }
    assert.equal(schema.safeParse({ ...tenant, rentDueDay: 29 }).success, false);
    assert.equal(schema.safeParse({ ...tenant, documents: [null] }).success, false);
  }
});

test("generated IDs accept real UUIDs and reject malformed variants instead of coercing them", () => {
  assert.equal(UpdateTenantParams.parse({ id: tenantId }).id, tenantId);
  for (const id of [undefined, 123, "not-a-uuid", "11111111-1111-1111-1111-111111111111"]) {
    assert.equal(UpdateTenantParams.safeParse({ id }).success, false);
  }
});

test("management validation retains optional/null links and bounded, non-coerced amounts", () => {
  const valid = SaveManagementRecordBody.parse({ amount: 100, tenantId, propertyId: null });
  assert.equal(valid.tenantId, tenantId);
  assert.equal(valid.propertyId, null);
  assert.equal(SaveManagementRecordBody.safeParse({ amount: "100" }).success, false);
  assert.equal(SaveManagementRecordBody.safeParse({ amount: 100000001 }).success, false);
});

test("bounded collection validation and non-finite numbers fail closed under patched Zod 4", () => {
  const result = z.array(z.number()).max(5).safeParse(Array(1000).fill("invalid"));
  assert.equal(result.success, false);
  assert.equal(z.number().safeParse(Infinity).success, false);
});
