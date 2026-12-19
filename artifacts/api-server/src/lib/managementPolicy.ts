import { z } from "zod";

export const calendarDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => {
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}, "Enter a valid date as YYYY-MM-DD.");
export const rentMonth = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
export const todayIndia = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

export function buildReminders(
  tenants: { id: string; name: string; phone: string; rent: number; rentDueDay: number; moveInDate: string; leaseEndDate: string }[],
  payments: { tenantId: string | null; amount: number; month: string }[],
  leaseReminders: boolean,
  today = todayIndia(),
) {
  const result: { tenantId: string; name: string; phone: string; type: "due" | "overdue" | "lease"; date: string; amount: number }[] = [];
  for (const tenant of tenants) {
    // Include unpaid months from move-in, at most 10 years of history.
    const first = /^\d{4}-\d{2}-\d{2}$/.test(tenant.moveInDate) ? tenant.moveInDate.slice(0, 7) : today.slice(0, 7);
    const current = today.slice(0, 7);
    let cursor = first;
    for (let i = 0; i < 120 && cursor <= current; i++) {
      const dueDate = `${cursor}-${String(tenant.rentDueDay).padStart(2, "0")}`;
      const paid = payments.filter(p => p.tenantId === tenant.id && p.month === cursor).reduce((sum, p) => sum + p.amount, 0);
      const balance = Math.max(0, tenant.rent - paid);
      const daysUntil = (Date.parse(`${dueDate}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000;
      if (balance && daysUntil <= 7) result.push({ tenantId: tenant.id, name: tenant.name, phone: tenant.phone, type: daysUntil < 0 ? "overdue" : "due", date: dueDate, amount: balance });
      const [year, month] = cursor.split("-").map(Number);
      cursor = month === 12 ? `${year + 1}-01` : `${year}-${String(month + 1).padStart(2, "0")}`;
    }
    if (leaseReminders && tenant.leaseEndDate) {
      const days = (Date.parse(`${tenant.leaseEndDate}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000;
      if (days <= 30) result.push({ tenantId: tenant.id, name: tenant.name, phone: tenant.phone, type: "lease", date: tenant.leaseEndDate, amount: 0 });
    }
  }
  return result.sort((a, b) => a.date.localeCompare(b.date));
}
