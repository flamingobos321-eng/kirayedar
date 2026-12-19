import { useDeleteManagementRecord, useGetManagement, useListTenants, useSaveManagementRecord, type ManagementRecord } from "@workspace/api-client-react";
import { useLocalSearchParams } from "expo-router";
import React, { useMemo, useState } from "react";
import { DeleteControl } from "@/components/manage/kit";
import { Alert } from "react-native";
import { Button, Chips, Editor, Empty, ErrorLine, ErrorState, Field, Hero, Loading, Page, Row, SectionTitle, errorText, inr, isDate, isMonth, parseRupees, thisMonth, today, useInvalidateWorkspace } from "@/components/manage/kit";

export default function PaymentsScreen() {
  const params = useLocalSearchParams<{ tenantId?: string }>();
  const query = useGetManagement();
  const tenantsQuery = useListTenants();
  const save = useSaveManagementRecord();
  const remove = useDeleteManagementRecord();
  const invalidate = useInvalidateWorkspace();
  const [month, setMonthFilter] = useState(thisMonth());
  const [editing, setEditing] = useState<ManagementRecord | "new" | null>(null);
  const [tenantId, setTenantId] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(today());
  const [forMonth, setForMonth] = useState(thisMonth());
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  const tenants = useMemo(() => tenantsQuery.data?.tenants ?? [], [tenantsQuery.data]);
  if (query.isPending || tenantsQuery.isPending) return <Loading />;
  if (query.isError || !query.data) return <ErrorState onRetry={() => query.refetch()} />;
  const payments = query.data.records.filter((r) => r.kind === "payments" && (!params.tenantId || r.tenantId === params.tenantId));
  const monthPayments = payments.filter((p) => p.month === month).sort((a, b) => b.date.localeCompare(a.date));
  const months = Array.from(new Set([thisMonth(), ...payments.map((p) => p.month)])).sort().reverse().slice(0, 12);
  const scopeTenants = params.tenantId ? tenants.filter((t) => t.id === params.tenantId) : tenants;

  const open = (r: ManagementRecord | "new") => {
    setEditing(r);
    setError("");
    if (r === "new") {
      setTenantId(params.tenantId ?? tenants[0]?.id ?? "");
      setAmount(""); setDate(today()); setForMonth(month); setNote("");
    } else {
      setTenantId(r.tenantId ?? ""); setAmount(String(r.amount)); setDate(r.date); setForMonth(r.month); setNote(r.note);
    }
  };

  const submit = async () => {
    const value = parseRupees(amount);
    if (!tenantId) return setError("Choose which tenant paid.");
    if (!Number.isInteger(value) || value < 1) return setError("Enter the amount received in whole rupees.");
    if (!isDate(date)) return setError("Payment date must be YYYY-MM-DD.");
    if (!isMonth(forMonth)) return setError("Rent month must be YYYY-MM.");
    const tenant = tenants.find((t) => t.id === tenantId);
    try {
      await save.mutateAsync({ kind: "payments", data: { ...(editing && editing !== "new" ? { id: editing.id } : {}), tenantId, propertyId: tenant?.propertyId ?? null, name: tenant?.name ?? "", amount: value, date, month: forMonth, note: note.trim() } });
      await invalidate();
      setEditing(null);
    } catch (e) { setError(errorText(e, "Could not save this payment.")); }
  };

  const totalReceived = monthPayments.reduce((s, p) => s + p.amount, 0);
  const expected = scopeTenants.reduce((s, t) => s + t.rent, 0);

  return (
    <Page>
      <Hero eyebrow={`LEDGER · ${month}`} title={`${inr(totalReceived)} of ${inr(expected)}`} copy="Record full or partial payments. Each entry keeps its own date." icon="credit-card" />
      <Button label="Record payment" icon="plus" onPress={() => open("new")} disabled={tenants.length === 0} testID="add-payment" />
      <Chips label="Rent month" options={months.map((m) => ({ value: m, label: m }))} value={month} onChange={setMonthFilter} />
      <SectionTitle title="By tenant" />
      {scopeTenants.length === 0 ? <Empty icon="users" title="No tenants yet" copy="Add a tenant first, then record rent against them." /> : scopeTenants.map((t) => {
        const paid = monthPayments.filter((p) => p.tenantId === t.id).reduce((s, p) => s + p.amount, 0);
        const status = paid >= t.rent ? "PAID" : paid > 0 ? `PARTIAL · ${inr(t.rent - paid)} DUE` : "UNPAID";
        return <Row key={t.id} icon="user" title={t.name} sub={`Rent ${inr(t.rent)}`} amount={inr(paid)} tag={status} />;
      })}
      <SectionTitle title="Entries" />
      {monthPayments.length === 0 ? <Empty icon="inbox" title="Nothing recorded for this month" copy="Payments you record will appear here and can be edited later." /> : monthPayments.map((p) => (
        <Row key={p.id} icon="arrow-down-left" title={tenants.find((t) => t.id === p.tenantId)?.name ?? (p.name || "Removed tenant")} sub={`Paid ${p.date}${p.note ? ` · ${p.note}` : ""}`} amount={inr(p.amount)} onPress={() => open(p)} />
      ))}
      <Editor visible={editing !== null} title={editing === "new" ? "Record payment" : "Edit payment"} onClose={() => setEditing(null)}>
        <Chips label="Tenant *" options={tenants.map((t) => ({ value: t.id, label: t.name }))} value={tenantId} onChange={setTenantId} />
        <Field label="Amount received (INR) *" value={amount} onChangeText={setAmount} placeholder="e.g. 7500" keyboardType="number-pad" hint="Partial amounts are fine. Add another entry for the balance." />
        <Field label="Payment date *" value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" />
        <Field label="Rent month *" value={forMonth} onChangeText={setForMonth} placeholder="YYYY-MM" />
        <Field label="Note" value={note} onChangeText={setNote} placeholder="UPI ref, cash, cheque no." />
        <ErrorLine text={error} />
        <Button label="Save payment" icon="check" onPress={submit} busy={save.isPending} />
        {editing && editing !== "new" ? <DeleteControl key={editing.id} label="Delete payment" message={`${inr(editing.amount)} will be removed from the rent ledger.`} onDelete={async () => {
          await remove.mutateAsync({ kind: "payments", id: editing.id }); await invalidate(); setEditing(null);
        }} /> : null}
      </Editor>
    </Page>
  );
}
