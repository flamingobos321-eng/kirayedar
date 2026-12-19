import { useGetManagement, useSaveManagementRecord } from "@workspace/api-client-react";
import React, { useState } from "react";
import { Button, Chips, ErrorLine, ErrorState, Field, Hero, Loading, Notice, Page, Row, SectionTitle, errorText, useInvalidateWorkspace } from "@/components/manage/kit";

const TOPICS = ["Billing", "Tenants", "Payments", "Documents", "Bug", "Other"];

export default function SupportScreen() {
  const query = useGetManagement();
  const save = useSaveManagementRecord();
  const invalidate = useInvalidateWorkspace();
  const [topic, setTopic] = useState(TOPICS[0]);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  if (query.isPending) return <Loading />;
  if (query.isError || !query.data) return <ErrorState onRetry={() => query.refetch()} />;
  const ws = query.data;
  const tickets = ws.records.filter((r) => r.kind === "support").sort((a, b) => b.date.localeCompare(a.date));

  const submit = async () => {
    setSent(false);
    if (!subject.trim()) return setError("Add a short subject.");
    if (message.trim().length < 10) return setError("Describe the issue in a little more detail.");
    try {
      await save.mutateAsync({ kind: "support", data: { name: subject.trim(), category: topic, note: message.trim() } });
      await invalidate();
      setSubject(""); setMessage(""); setError(""); setSent(true);
    } catch (e) { setError(errorText(e, "Could not submit your request.")); }
  };

  return (
    <Page>
      <Hero eyebrow={ws.prioritySupport ? "PRIORITY SUPPORT" : "SUPPORT"} title="Tell us what is stuck." copy={ws.prioritySupport ? "Portfolio requests go to the front of the owner's queue." : "Requests join the app owner's support queue. Track their status below."} icon="life-buoy" />
      <Chips label="Topic" options={TOPICS.map((t) => ({ value: t, label: t }))} value={topic} onChange={setTopic} />
      <Field label="Subject *" value={subject} onChangeText={setSubject} placeholder="e.g. Payment shows twice" />
      <Field label="Details *" value={message} onChangeText={setMessage} placeholder="What happened and what you expected." multiline />
      <ErrorLine text={error} />
      {sent ? <Notice text="Request received in the owner's queue. Track its status below." /> : null}
      <Button label="Submit request" icon="send" onPress={submit} busy={save.isPending} testID="submit-support" />
      <SectionTitle title="Your requests" />
      {tickets.length === 0 ? <Notice text="No requests yet." /> : tickets.map((t) => (
        <Row key={t.id} icon="message-square" title={t.name} sub={`${t.category} · ${t.date}`} tag={(t.status || "open").toUpperCase()} />
      ))}
    </Page>
  );
}
