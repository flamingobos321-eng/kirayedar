export const finalPlans = [
  { id: "free" as const, name: "Free", maxTenants: 1, monthlyPriceRupees: 0, annualPriceRupees: 0, perTenant: false, features: ["1 tenant", "Basic tenant and property records", "Manual rent tracking"] },
  { id: "basic" as const, name: "Basic", maxTenants: 1000, monthlyPriceRupees: 10, annualPriceRupees: 120, perTenant: true, features: ["₹10 per tenant per month", "Tenant and property management", "Rent tracking and payment history", "Due and overdue reminders", "Rental agreement and KYC document storage", "Basic expense tracking"] },
  { id: "plus" as const, name: "Plus", maxTenants: 10, monthlyPriceRupees: 99, annualPriceRupees: 999, perTenant: false, features: ["Up to 10 tenants", "Everything in Basic", "Multiple properties", "Lease expiry reminders", "Expense summaries and downloadable reports"] },
  { id: "portfolio" as const, name: "Portfolio", maxTenants: 30, monthlyPriceRupees: 249, annualPriceRupees: 2499, perTenant: false, features: ["Up to 30 tenants", "Everything in Plus", "Larger rental portfolio management", "Consolidated reports", "Priority support"] },
];

export function packageFeatures(planId: string) {
  const paid = planId !== "free";
  const reports = ["plus", "portfolio", "five", "twenty"].includes(planId);
  return {
    canExpenses: paid,
    canReports: reports,
    canDocuments: paid,
    multipleProperties: reports,
    prioritySupport: planId === "portfolio",
  };
}

export function tenantLimit(account: { planId: string; tenantAllowance: number }, fixedLimit: number) {
  return account.planId === "basic" ? Math.max(1, account.tenantAllowance) : fixedLimit;
}

export function basicPrice(quantity: number, annual: boolean) {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 1000) throw new Error("Choose 1–1000 tenant places.");
  return quantity * (annual ? 120 : 10);
}
