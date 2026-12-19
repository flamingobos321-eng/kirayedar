import { test } from "node:test";
import assert from "node:assert/strict";
import { buildReminders, calendarDate } from "./managementPolicy";
import { basicPrice, packageFeatures, tenantLimit } from "./packageCatalog";

test("final Basic prices are transparent per-tenant and per-year", () => {
  assert.equal(basicPrice(5, false), 50);
  assert.equal(basicPrice(5, true), 600);
  assert.equal(basicPrice(1, true), 120);
  assert.throws(() => basicPrice(0, true));
  assert.throws(() => basicPrice(1.5, false));
});
test("Basic allowance is purchased capacity, not arbitrary catalog maximum", () => {
  assert.equal(tenantLimit({ planId: "basic", tenantAllowance: 5 }, 1000), 5);
  assert.equal(tenantLimit({ planId: "plus", tenantAllowance: 1 }, 10), 10);
});
test("feature boundaries match the final packages", () => {
  assert.equal(packageFeatures("free").canExpenses, false);
  assert.equal(packageFeatures("basic").canDocuments, true);
  assert.equal(packageFeatures("basic").canReports, false);
  assert.equal(packageFeatures("plus").canReports, true);
  assert.equal(packageFeatures("portfolio").prioritySupport, true);
});
test("rejects invalid calendar dates", () => {
  assert.equal(calendarDate.safeParse("2026-02-30").success, false);
  assert.equal(calendarDate.safeParse("2028-02-29").success, true);
});
const tenant = { id: "a", name: "Test", phone: "", rent: 1000, rentDueDay: 5, moveInDate: "2026-09-01", leaseEndDate: "2026-11-01" };
test("partial payments reduce arrears, paid months disappear, lease expiry included", () => {
  const reminders = buildReminders([tenant], [{ tenantId: "a", amount: 400, month: "2026-09" }, { tenantId: "a", amount: 1000, month: "2026-10" }], true, "2026-10-27");
  assert.equal(reminders.length, 2);
  assert.equal(reminders[0].amount, 600);
  assert.equal(reminders[0].type, "overdue");
  assert.equal(reminders[1].type, "lease");
});
test("Basic omits lease reminders and upcoming tenants do not owe past rent", () => {
  assert.deepEqual(buildReminders([{ ...tenant, moveInDate: "2027-01-01", leaseEndDate: "" }], [], false, "2026-10-27"), []);
});
