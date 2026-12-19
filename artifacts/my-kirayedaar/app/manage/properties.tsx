import { useDeleteManagementRecord, useGetManagement, useListTenants, useSaveManagementRecord, type ManagementRecord } from "@workspace/api-client-react";
import React, { useState } from "react";
import { DeleteControl } from "@/components/manage/kit";
import { Alert, View } from "react-native";
import { Button, Editor, Empty, ErrorLine, ErrorState, Field, Hero, Loading, Notice, Page, Row, SectionTitle, errorText, useInvalidateWorkspace } from "@/components/manage/kit";

export default function PropertiesScreen() {
  const query = useGetManagement();
  const tenantsQuery = useListTenants();
  const save = useSaveManagementRecord();
  const remove = useDeleteManagementRecord();
  const invalidate = useInvalidateWorkspace();
  const [editing, setEditing] = useState<ManagementRecord | "new" | null>(null);
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  if (query.isPending) return <Loading />;
  if (query.isError || !query.data) return <ErrorState onRetry={() => query.refetch()} />;
  const ws = query.data;
  const properties = ws.records.filter((r) => r.kind === "properties");
  const tenants = tenantsQuery.data?.tenants ?? [];
  const atLimit = !ws.multipleProperties && properties.length >= 1;

  const open = (r: ManagementRecord | "new") => {
    setEditing(r);
    setError("");
    setName(r === "new" ? "" : r.name);
    setAddress(r === "new" ? "" : r.address);
    setNote(r === "new" ? "" : r.note);
  };

  const submit = async () => {
    if (!name.trim()) return setError("Give the property a name, like 'Indiranagar 2BHK'.");
    try {
      await save.mutateAsync({ kind: "properties", data: { ...(editing && editing !== "new" ? { id: editing.id } : {}), name: name.trim(), address: address.trim(), note: note.trim() } });
      await invalidate();
      setEditing(null);
    } catch (e) {
      setError(errorText(e, "Could not save this property."));
    }
  };

  return (
    <Page>
      <Hero eyebrow="PROPERTIES" title={`${properties.length} ${properties.length === 1 ? "property" : "properties"}`} copy="Group tenants, payments and expenses by building or flat." icon="home" />
      {atLimit ? <Notice tone="warn" text="Your package includes one property. Portfolio adds multiple properties and consolidated reports." /> : null}
      <Button label="Add property" icon="plus" onPress={() => open("new")} disabled={atLimit} testID="add-property" />
      <SectionTitle title="Saved" />
      {properties.length === 0 ? (
        <Empty icon="map-pin" title="No properties yet" copy="Add your first building or flat, then link tenants to it from the tenant form." />
      ) : properties.map((p) => {
        const linked = tenants.filter((t) => t.propertyId === p.id).length;
        return <Row key={p.id} icon="home" title={p.name} sub={p.address || "No address"} tag={`${linked} TENANT${linked === 1 ? "" : "S"}`} onPress={() => open(p)} />;
      })}
      <Editor visible={editing !== null} title={editing === "new" ? "New property" : "Edit property"} onClose={() => setEditing(null)}>
        <Field label="Name *" value={name} onChangeText={setName} placeholder="e.g. Koramangala 3rd block, Flat 204" />
        <Field label="Address" value={address} onChangeText={setAddress} placeholder="Street, area, city, PIN" multiline />
        <Field label="Note" value={note} onChangeText={setNote} placeholder="Society contact, meter numbers…" multiline />
        <ErrorLine text={error} />
        <Button label="Save property" icon="check" onPress={submit} busy={save.isPending} />
        {editing && editing !== "new" ? <DeleteControl key={editing.id} label="Delete property" message="Only an unlinked property can be deleted. Reassign linked tenants and financial records first." onDelete={async () => {
          await remove.mutateAsync({ kind: "properties", id: editing.id }); await invalidate(); setEditing(null);
        }} /> : null}
      </Editor>
    </Page>
  );
}
