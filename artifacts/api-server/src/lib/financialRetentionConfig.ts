import configuration from "../config/financial-retention.json";
import policyDraft from "../config/financial-retention-policy-draft.json";

export const financialCategories = ["rent_payments", "security_deposits", "expenses", "subscription_invoices", "payment_transactions", "financial_audit"] as const;
export type FinancialCategory = typeof financialCategories[number];
export type FinancialCounts = Record<FinancialCategory, number>;
export interface AdviserApproval {
  adviser: string;
  qualification: "CA" | "lawyer";
  approvalReference: string;
  approvedAt: string;
  scheduleSha256: string;
}
export interface FinancialRule {
  category: FinancialCategory;
  label: string;
  period: { value: number; unit: "days" | "calendar_months" | "calendar_years" } | null;
  startEvent: { event: string; sourceField: string; timezone: string; calendarConvention: string } | null;
  requiredFields: string[];
  legalBasis: string | null;
  approval: AdviserApproval | null;
}
export interface FinancialConfiguration {
  version: string;
  disabledPolicyDraft: string;
  automaticDeletionEnabled: boolean;
  selectiveArchiveEnabled: boolean;
  afterClosureAccess: string;
  approval: AdviserApproval | null;
  rules: FinancialRule[];
}
// Source-controlled, not editable through customer APIs. No lease-derived defaults.
export const financialConfiguration = configuration as FinancialConfiguration;
export const disabledFinancialPolicy = policyDraft;
const approvalComplete = (a: AdviserApproval | null) => !!a &&
  ["CA", "lawyer"].includes(a.qualification) && a.adviser.trim().length > 0 &&
  a.approvalReference.trim().length > 0 && Number.isFinite(Date.parse(a.approvedAt)) &&
  /^[a-f0-9]{64}$/.test(a.scheduleSha256);

export function ruleGaps(rule: FinancialRule): string[] {
  return [
    !rule.period || !Number.isSafeInteger(rule.period.value) || rule.period.value <= 0 ||
      !["days", "calendar_months", "calendar_years"].includes(rule.period.unit) ? "Approved period missing" : "",
    !rule.startEvent || !Object.values(rule.startEvent).every(v => typeof v === "string" && v.trim()) ? "Approved start event, source field and calendar convention missing" : "",
    !rule.requiredFields.length || rule.requiredFields.some(f => !/^[a-z][a-z0-9_]*$/.test(f) ||
      /aadhaar|aadhar|(^|_)pan($|_)|kyc|identity_document|password|token|secret/.test(f)) ? "Approved minimised financial field list missing or unsafe" : "",
    !rule.legalBasis?.trim() ? "Approved legal basis missing" : "",
    !approvalComplete(rule.approval) ? "Qualified adviser approval/reference missing" : "",
  ].filter(Boolean);
}
export function financialConfigurationStatus(config = financialConfiguration) {
  if (config.disabledPolicyDraft !== policyDraft.id || policyDraft.executionMode !== "disabled" || policyDraft.activationApproved ||
      policyDraft.accountClosure.maximumEligibleDeletionDelayDays !== 30 || policyDraft.accountClosure.isMinimumRetentionPeriod ||
      policyDraft.tenantClosure.agreementExpiryIsClosure || policyDraft.tenantClosure.changesExistingAgreementRules ||
      policyDraft.tenantClosure.appliesAsFinancialStartTrigger || policyDraft.exceptions.automaticReleaseEnabled ||
      policyDraft.categoryInstructions.length !== financialCategories.length ||
      financialCategories.some(c => policyDraft.categoryInstructions.filter(r => r.category === c && r.deadline === "accountClosure").length !== 1)) {
    throw new Error("Recorded policy must remain a complete, disabled source mapping; it cannot activate financial actions or alter tenancy rules.");
  }
  if (config.automaticDeletionEnabled || config.selectiveArchiveEnabled) {
    throw new Error("Financial automation/archive activation is not supported in this release. Approval and implementation verification must precede activation.");
  }
  if (config.afterClosureAccess !== "app_owner_review_only" ||
    config.rules.length !== financialCategories.length ||
    financialCategories.some(c => config.rules.filter(r => r.category === c).length !== 1)) {
    throw new Error("Financial configuration must cover exactly six categories with restricted access.");
  }
  return {
    version: config.version, automaticDeletionEnabled: false, selectiveArchiveEnabled: false,
    afterClosureAccess: config.afterClosureAccess, approved: approvalComplete(config.approval) && config.rules.every(r => ruleGaps(r).length === 0),
    launchBlockers: [
      "The supplied policy records a 30-day maximum eligible-deletion deadline, not a minimum financial retention period. Event-field/timezone/deadline mapping, category-specific fields, legal bases and exception rules still require confirmation.",
      ...(!approvalComplete(config.approval) ? ["Overall qualified CA/lawyer approval is pending."] : []),
      "Selective archive, expiry processing and backup deletion/restoration need implementation verification before activation.",
      ...config.rules.flatMap(r => ruleGaps(r).length ? [`${r.label}: ${ruleGaps(r).join("; ")}`] : []),
    ],
    rules: config.rules.map(r => ({ ...r, ready: ruleGaps(r).length === 0, gaps: ruleGaps(r) })),
  };
}
export const emptyFinancialCounts = (): FinancialCounts => Object.fromEntries(financialCategories.map(k => [k, 0])) as FinancialCounts;
export const hasFinancialRecords = (counts: FinancialCounts) => financialCategories.some(k => counts[k] > 0);
// Fail closed on accidental activation or removal of a category.
financialConfigurationStatus();
