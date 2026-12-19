import { Router, type IRouter } from "express";
import { ListPlansResponse } from "@workspace/api-zod";
import { db, plansTable } from "@workspace/db";
import { finalPlans } from "../lib/packageCatalog";
import { inArray } from "drizzle-orm";

const router: IRouter = Router();

const defaultPlans = [
  { id: "free" as const, name: "Free", maxTenants: 1, monthlyPriceRupees: 0, active: true },
  { id: "five" as const, name: "Starter", maxTenants: 5, monthlyPriceRupees: 50, active: true },
  { id: "twenty" as const, name: "Plus", maxTenants: 20, monthlyPriceRupees: 100, active: true },
];

router.get("/plans", async (_req, res): Promise<void> => {
  await db.insert(plansTable).values([
    ...defaultPlans.map(plan => ({ ...plan, active: false })),
    ...finalPlans.map(({ id, name, maxTenants, monthlyPriceRupees }) => ({ id, name, maxTenants, monthlyPriceRupees, active: true })),
  ]).onConflictDoNothing();
  await db.update(plansTable).set({ active: false }).where(inArray(plansTable.id, ["five", "twenty"]));
  const plans = await db.select().from(plansTable).orderBy(plansTable.monthlyPriceRupees);
  res.json(ListPlansResponse.parse({ plans: plans.map(plan => {
    const catalog = finalPlans.find(item => item.id === plan.id);
    return { ...plan, ...(catalog ? { annualPriceRupees: catalog.annualPriceRupees, perTenant: catalog.perTenant, features: catalog.features } : {}),
      legacy: !catalog, checkoutAvailable: false };
  }) }));
});

export default router;
