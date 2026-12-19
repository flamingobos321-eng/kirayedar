import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyFinancialCounts, financialCategories, financialConfiguration, financialConfigurationStatus, hasFinancialRecords, ruleGaps, type FinancialRule } from "./financialRetentionConfig";
import { disabledFinancialPolicy } from "./financialRetentionConfig";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

test("six independent financial rules contain no inferred or lease-derived approval values", () => {
  const report = financialConfigurationStatus();
  assert.equal(report.approved, false);
  assert.equal(report.automaticDeletionEnabled, false);
  assert.equal(report.selectiveArchiveEnabled, false);
  assert.deepEqual(report.rules.map(r => r.category), [...financialCategories]);
  for (const rule of report.rules) {
    assert.equal(rule.ready, false);
    assert.equal(rule.period, null);
    assert.equal(rule.startEvent, null);
    assert.equal(rule.legalBasis, null);
    assert.deepEqual(rule.requiredFields, []);
    assert.equal(rule.approval, null);
    assert.equal(rule.gaps.length, 5);
  }
});
test("accidental activation, broadened access or missing categories fail closed", () => {
  for (const overrides of [
    { automaticDeletionEnabled: true }, { selectiveArchiveEnabled: true },
    { afterClosureAccess: "all_landlords" }, { rules: financialConfiguration.rules.slice(1) },
    { rules: financialConfiguration.rules.map(() => financialConfiguration.rules[0]) },
  ]) assert.throws(() => financialConfigurationStatus({ ...financialConfiguration, ...overrides }));
});
test("period alone is never approval; synthetic complete adviser metadata remains non-activated", () => {
  const sample: FinancialRule = { ...financialConfiguration.rules[0],
    period: { value: 1, unit: "days" }, startEvent: null };
  assert.ok(ruleGaps(sample).length > 0);
  const complete: FinancialRule = { ...sample,
    startEvent: { event: "Synthetic fixture settlement", sourceField: "paid_at", timezone: "UTC", calendarConvention: "Synthetic fixture only" },
    requiredFields: ["transaction_reference", "amount"], legalBasis: "Synthetic test basis, not a real legal determination",
    approval: { adviser: "Synthetic adviser", qualification: "CA", approvedAt: "2026-01-01", approvalReference: "SYNTHETIC-ONLY", scheduleSha256: "a".repeat(64) },
  };
  assert.deepEqual(ruleGaps(complete), []);
  assert.ok(ruleGaps({ ...complete, requiredFields: ["aadhaar_number"] }).length);
  assert.ok(ruleGaps({ ...complete, approval: null }).length);
  assert.equal(financialConfigurationStatus({ ...financialConfiguration, rules: [complete, ...financialConfiguration.rules.slice(1)] }).automaticDeletionEnabled, false);
});
test("every financial category blocks unapproved erasure, regardless of how old it is", () => {
  assert.equal(hasFinancialRecords(emptyFinancialCounts()), false);
  for (const category of financialCategories) assert.equal(hasFinancialRecords({ ...emptyFinancialCounts(), [category]: 1 }), true);
});
test("latest supplied policy is fingerprinted, mapped across six categories and cannot act as activation approval", () => {
  const draft = disabledFinancialPolicy;
  const source = readFileSync(new URL("../../../../attached_assets/approved_1793182588388.docx", import.meta.url));
  assert.equal(createHash("sha256").update(source).digest("hex"), draft.source.sha256);
  assert.equal(draft.source.effectiveDate, "2026-10-28");
  assert.equal(draft.executionMode, "disabled");
  assert.equal(draft.activationApproved, false);
  assert.deepEqual(draft.categoryInstructions.map(r => r.category), [...financialCategories]);
  assert.equal(draft.accountClosure.event, "confirmed_landlord_account_closure");
  assert.equal(draft.accountClosure.maximumEligibleDeletionDelayDays, 30);
  assert.equal(draft.accountClosure.isMinimumRetentionPeriod, false);
  assert.equal(draft.accountClosure.sourceField, null);
  assert.equal(draft.accountClosure.processingTimezone, null);
  assert.equal(draft.accountClosure.deadlineCalculationConvention, null);
  assert.equal(draft.tenantClosure.agreementExpiryIsClosure, false);
  assert.equal(draft.tenantClosure.appliesAsFinancialStartTrigger, false);
  assert.equal(draft.exceptions.defaultReviewIntervalDays, null);
  assert.equal(draft.exceptions.automaticReleaseEnabled, false);
  assert.equal(draft.unresolved.perCategoryRequiredFinancialFields, null);
  assert.equal(draft.unresolved.perCategoryLegalBases, null);
  assert.equal(draft.unresolved.backupExpiryDays, null);
  assert.equal(financialConfigurationStatus().approved, false);
  assert.throws(() => financialConfigurationStatus({ ...financialConfiguration, disabledPolicyDraft: "unknown-policy" }));
});
