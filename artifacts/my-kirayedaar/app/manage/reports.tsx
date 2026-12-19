import { useGetManagement, useListTenants, type ManagementRecord } from "@workspace/api-client-react";
import React, { useState } from "react";
import { Alert } from "react-native";
import { Button, Chips, ErrorState, Hero, Loading, Locked, Notice, Page, Row, SectionTitle, errorText, inr, today } from "@/components/manage/kit";
import { exportCsv, toCsv } from "@/lib/csv";

export default function ReportsScreen() {
  const query = useGetManagement();
  const tenantsQuery = useListTenants();
  const [year, setYear] = useState(today().slice(0, 4));
  const [busy, setBusy] = useState("");

  if (query.isPending || tenantsQuery.isPending) return <Loading />;
  if (query.isError || !query.data) return <ErrorState onRetry={() => query.refetch()} />;
  const ws = query.data;
  if (!ws.canReports) return <Page><Locked title="Reports are on Plus and Portfolio" copy="Download rent and expense ledgers as CSV for your CA or ITR filing." /></Page>;

  const tenants = tenantsQuery.data?.tenants ?? [];
  const properties = ws.records.filter((r) => r.kind === "properties");
  const propName = (id: string | null) => properties.find((p) => p.id === id)?.name ?? "";
  const tenantName = (r: ManagementRecord) => tenants.find((t) => t.id === r.tenantId)?.name ?? r.name;
  const inYear = (r: ManagementRecord) => (r.date || r.month).startsWith(year);
  const payments = ws.records.filter((r) => r.kind === "payments" && inYear(r));
  const expenses = ws.records.filter((r) => r.kind === "expenses" && inYear(r));
  const income = payments.reduce((s, r) => s + r.amount, 0);
  const spent = expenses.reduce((s, r) => s + r.amount, 0);
  const years = Array.from(new Set([today().slice(0, 4), ...ws.records.map((r) => (r.date || r.month).slice(0, 4)).filter(Boolean)])).sort().reverse();

  const run = async (key: string, file: string, csv: string) => {
    setBusy(key);
    try { await exportCsv(file, csv); }
    catch (e) { Alert.alert("Export failed", errorText(e, "Try again.")); }
    finally { setBusy(""); }
  };

  const ledger = () => toCsv(
    ["Type", "Date", "Rent month", "Tenant / item", "Property", "Category", "Amount (INR)", "Note"],
    [
      ...payments.map((r) => ["Rent received", r.date, r.month, tenantName(r), propName(r.propertyId), "Rent", r.amount, r.note]),
      ...expenses.map((r) => ["Expense", r.date, r.month, r.name, propName(r.propertyId), r.category, -r.amount, r.note]),
    ].sort((a, b) => String(a[1]).localeCompare(String(b[1]))),
  );

  const consolidated = () => {
    const groups = [...properties.map((p) => ({ id: p.id as string | null, name: p.name })), { id: null, name: "Unassigned" }];
    return toCsv(["Property", "Rent received (INR)", "Expenses (INR)", "Net (INR)", "Tenants"], groups.map((g) => {
      const inc = payments.filter((r) => r.propertyId === g.id).reduce((s, r) => s + r.amount, 0);
      const exp = expenses.filter((r) => r.propertyId === g.id).reduce((s, r) => s + r.amount, 0);
      return [g.name, inc, exp, inc - exp, tenants.filter((t) => (t.propertyId ?? null) === g.id).length];
    }));
  };

  return (
    <Page>
      <Hero eyebrow={`YEAR ${year}`} title={`${inr(income - spent)} net`} copy={`${inr(income)} rent received · ${inr(spent)} expenses`} icon="bar-chart-2" />
      <Chips label="Year" options={years.map((y) => ({ value: y, label: y }))} value={year} onChange={setYear} />
      <SectionTitle title="Downloads" />
      <Button label="Download ledger CSV" icon="download" onPress={() => run("ledger", `kiraydar-ledger-${year}.csv`, ledger())} busy={busy === "ledger"} />
      {ws.prioritySupport ? (
        <>
          <Button label="Consolidated by property CSV" icon="layers" variant="soft" onPress={() => run("cons", `kiraydar-portfolio-${year}.csv`, consolidated())} busy={busy === "cons"} />
          <SectionTitle title="Portfolio summary" />
          {properties.map((p) => {
            const inc = payments.filter((r) => r.propertyId === p.id).reduce((s, r) => s + r.amount, 0);
            const exp = expenses.filter((r) => r.propertyId === p.id).reduce((s, r) => s + r.amount, 0);
            return <Row key={p.id} icon="home" title={p.name} sub={`In ${inr(inc)} · Out ${inr(exp)}`} amount={inr(inc - exp)} />;
          })}
        </>
      ) : <Notice text="Consolidated multi-property reports are part of Portfolio." />}
      <Notice text="Exports are plain CSV. Cells that start with =, +, - or @ are escaped so spreadsheets will not run them as formulas." />
    </Page>
  );
}
