import { useDeleteManagementRecord, useGetManagement, useSaveManagementRecord, type ManagementRecord } from "@workspace/api-client-react";
import React, { useState } from "react";
import { DeleteControl } from "@/components/manage/kit";
import { Alert } from "react-native";
import { Button, Chips, Editor, Empty, ErrorLine, ErrorState, Field, Hero, Loading, Locked, Page, Row, SectionTitle, errorText, inr, isDate, parseRupees, today, useInvalidateWorkspace } from "@/components/manage/kit";

const CATEGORIES = ["Maintenance", "Repairs", "Property tax", "Society charges", "Utilities", "Brokerage", "Insurance", "Other"];

export default function ExpensesScreen() {
  const query = useGetManagement();
  const save = useSaveManagementRecord();
  const remove = useDeleteManagementRecord();
  const invalidate = useInvalidateWorkspace();
  const [editing, setEditing] = useState<ManagementRecord | "new" | null>(null);
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(today());
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [propertyId, setPropertyId] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  if (query.isPending) return <Loading />;
  if (query.isError || !query.data) return <ErrorState onRetry={() => query.refetch()} />;
  const ws = query.data;
  if (!ws.canExpenses) return <Page><Locked title="Expenses are on paid packages" copy="Track maintenance, tax and repairs per property from Basic upwards. Your rent ledger stays free." /></Page>;
  const properties = ws.records.filter((r) => r.kind === "properties");
  const expenses = ws.records.filter((r) => r.kind === "expenses").sort((a, b) => b.date.localeCompare(a.date));
  const year = today().slice(0, 4);
  const yearTotal = expenses.filter((e) => e.date.startsWith(year)).reduce((s, e) => s + e.amount, 0);

  const open = (r: ManagementRecord | "new") => {
    setEditing(r); setError("");
    if (r === "new") { setName(""); setAmount(""); setDate(today()); setCategory(CATEGORIES[0]); setPropertyId(properties[0]?.id ?? ""); setNote(""); }
    else { setName(r.name); setAmount(String(r.amount)); setDate(r.date); setCategory(r.category || "Other"); setPropertyId(r.propertyId ?? ""); setNote(r.note); }
  };

  const submit = async () => {
    const value = parseRupees(amount);
    if (!name.trim()) return setError("Describe the expense.");
    if (!Number.isInteger(value) || value < 1) return setError("Enter the amount in whole rupees.");
    if (!isDate(date)) return setError("Date must be YYYY-MM-DD.");
    try {
      await save.mutateAsync({ kind: "expenses", data: { ...(editing && editing !== "new" ? { id: editing.id } : {}), name: name.trim(), amount: value, date, month: date.slice(0, 7), category, propertyId: propertyId || null, note: note.trim() } });
      await invalidate(); setEditing(null);
    } catch (e) { setError(errorText(e, "Could not save this expense.")); }
  };

  return (
    <Page>
      <Hero eyebrow={`EXPENSES · ${year}`} title={inr(yearTotal)} copy="Spent on your properties this calendar year." icon="file-minus" />
      <Button label="Add expense" icon="plus" onPress={() => open("new")} testID="add-expense" />
      <SectionTitle title="Recent" />
      {expenses.length === 0 ? <Empty icon="file-minus" title="No expenses recorded" copy="Log repairs, society charges and tax so your reports show real net income." /> : expenses.map((e) => (
        <Row key={e.id} icon="file-minus" title={e.name} sub={`${e.date} · ${properties.find((p) => p.id === e.propertyId)?.name ?? "No property"}`} amount={inr(e.amount)} tag={e.category.toUpperCase()} onPress={() => open(e)} />
      ))}
      <Editor visible={editing !== null} title={editing === "new" ? "New expense" : "Edit expense"} onClose={() => setEditing(null)}>
        <Field label="What was it for? *" value={name} onChangeText={setName} placeholder="e.g. Plumber, kitchen leak" />
        <Field label="Amount (INR) *" value={amount} onChangeText={setAmount} placeholder="e.g. 1850" keyboardType="number-pad" />
        <Field label="Date *" value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" />
        <Chips label="Category" options={CATEGORIES.map((c) => ({ value: c, label: c }))} value={category} onChange={setCategory} />
        <Chips label="Property" options={[{ value: "", label: "None" }, ...properties.map((p) => ({ value: p.id, label: p.name }))]} value={propertyId} onChange={setPropertyId} />
        <Field label="Note" value={note} onChangeText={setNote} placeholder="Bill number, vendor…" />
        <ErrorLine text={error} />
        <Button label="Save expense" icon="check" onPress={submit} busy={save.isPending} />
        {editing && editing !== "new" ? <DeleteControl key={editing.id} label="Delete expense" message={`${editing.name} will be removed from expenses.`} onDelete={async () => {
          await remove.mutateAsync({ kind: "expenses", id: editing.id }); await invalidate(); setEditing(null);
        }} /> : null}
      </Editor>
    </Page>
  );
}
