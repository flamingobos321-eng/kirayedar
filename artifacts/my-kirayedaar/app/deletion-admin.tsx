import { useQueryClient } from "@tanstack/react-query";
import { getListDeletionRequestsQueryKey, useGetAccountProfile, useListDeletionRequests, useProcessDeletionRequest } from "@workspace/api-client-react";
import type { DeletionRequest } from "@workspace/api-client-react";
import React, { useState } from "react";
import { useRouter } from "expo-router";
import { RefreshControl, StyleSheet, Text, TextInput, View } from "react-native";
import { Button, Chips, Empty, ErrorLine, ErrorState, Hero, Loading, Notice, Page, SectionTitle, errorText } from "@/components/manage/kit";
import { useColors } from "@/hooks/useColors";
import { FinancialRetentionPanel } from "@/components/manage/FinancialRetentionPanel";

type Decision = "legal_hold" | "release_hold" | "no_retention_required" | "financial_review";
const fmt = (d?: string | null) => d ? new Date(d).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "";

export default function DeletionAdminScreen() {
  const [showExceptions, setShowExceptions] = useState(false);
  const profile = useGetAccountProfile();
  const isOwner = profile.data?.role === "owner";
  const router = useRouter();
  const q = useListDeletionRequests({ query: { enabled: isOwner, queryKey: getListDeletionRequestsQueryKey() } });
  if (profile.isLoading) return <Loading />;
  if (!isOwner) return <Page><Empty icon="lock" title="Owner access only" copy="Deletion review is limited to the app owner." /></Page>;
  if (q.isLoading) return <Loading />;
  if (q.isError || !q.data) return <ErrorState message={errorText(q.error, "Could not load deletion requests.")} onRetry={() => q.refetch()} />;
  const open = q.data.requests.filter(r => r.status !== "completed");
  const done = q.data.requests.filter(r => r.status === "completed");
  return (
    <Page refresh={<RefreshControl refreshing={q.isRefetching} onRefresh={() => q.refetch()} />}>
      <Hero eyebrow="APP OWNER" title="Deletion review" copy="Document lawful reasons, review dates and handover decisions. Automatic financial retention stays disabled." icon="clipboard" />
      <Button label="Tenant privacy review" icon="shield" variant="soft" onPress={() => router.push("/tenant-privacy-admin")} testID="link-tenant-privacy-admin" />
      <Button label={showExceptions ? "Hide retention exceptions" : "Specific retention exceptions"} variant="soft" onPress={() => setShowExceptions(value => !value)} />
      {showExceptions ? <FinancialRetentionPanel /> : null}
      <SectionTitle title={`Open (${open.length})`} />
      {open.length === 0 ? <Empty icon="check-circle" title="No open requests" copy="New account deletion requests will appear here." /> : open.map(r => <ReviewCard key={r.id} r={r} />)}
      {done.length ? <SectionTitle title={`Completed (${done.length})`} /> : null}
      {done.map(r => <Meta key={r.id} r={r} />)}
    </Page>
  );
}

function Meta({ r }: { r: DeletionRequest }) {
  const colors = useColors();
  return <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]} testID={`deletion-request-${r.id}`}>
    <Text style={[styles.k, { color: colors.mutedForeground }]}>{r.status.toUpperCase()}</Text>
    <Text style={[styles.v, { color: colors.foreground }]} selectable>Account {r.accountId ?? "unknown"}</Text>
    <Text style={[styles.meta, { color: colors.mutedForeground }]}>Requested {fmt(r.createdAt)}{r.completedAt ? `  ·  Completed ${fmt(r.completedAt)}` : ""}</Text>
    {r.holdReviewAt ? <Text style={[styles.v, { color: colors.foreground }]}>{new Date(r.holdReviewAt).getTime() < Date.now() ? "OVERDUE REVIEW — action required" : "Review due"}: {fmt(r.holdReviewAt)}</Text> : null}
    {r.accessClosedAt ? <Text style={[styles.meta, { color: colors.foreground }]}>Workspace access closed {fmt(r.accessClosedAt)}. Erasure is not complete.</Text> : null}
    {r.financialReviewAt ? <Text style={[styles.meta, { color: colors.foreground }]}>{new Date(r.financialReviewAt).getTime() < Date.now() ? "OVERDUE FINANCIAL REVIEW" : "Financial review due"}: {fmt(r.financialReviewAt)} · {r.financialReviewAdminId}</Text> : null}
    {r.financialReviewReason ? <Text style={[styles.meta, { color: colors.foreground }]}>{r.financialReviewReason}</Text> : null}
    {r.holdReason ? <Text style={[styles.meta, { color: colors.foreground }]}>Hold reason: {r.holdReason}</Text> : null}
    {r.holdScope ? <Text style={[styles.meta, { color: colors.foreground }]}>Scope/minimum data: {r.holdScope}</Text> : null}
    {r.holdReleaseCriteria ? <Text style={[styles.meta, { color: colors.foreground }]}>Release criteria: {r.holdReleaseCriteria}</Text> : null}
    {r.holdAdminId ? <Text style={[styles.meta, { color: colors.mutedForeground }]}>Responsible authorised administrator: {r.holdAdminId}</Text> : null}
    {r.events?.slice(-8).map((e, i) => <Text key={`${e.at}-${i}`} style={[styles.meta, { color: colors.mutedForeground }]}>{fmt(e.at)} · {e.action} · {e.actorId}: {e.note}</Text>)}
  </View>;
}

function ReviewCard({ r }: { r: DeletionRequest }) {
  const colors = useColors();
  const queryClient = useQueryClient();
  const proc = useProcessDeletionRequest();
  const [decision, setDecision] = useState<Decision>("no_retention_required");
  const [typed, setTyped] = useState("");
  const [armed, setArmed] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState("");
  const [reason, setReason] = useState("");
  const [reviewDay, setReviewDay] = useState("");
  const [resolution, setResolution] = useState("");
  const [holdScope, setHoldScope] = useState("");
  const [releaseCriteria, setReleaseCriteria] = useState("");
  const valid = typed.trim() === "REVIEWED" && reason.trim().length >= 20 &&
    (!["legal_hold", "financial_review"].includes(decision) || (/^\d{4}-\d{2}-\d{2}$/.test(reviewDay) && new Date(`${reviewDay}T23:59:59+05:30`).getTime() > Date.now() && new Date(`${reviewDay}T23:59:59+05:30`).toISOString().slice(0, 10) === reviewDay)) &&
    (decision !== "no_retention_required" || resolution.trim().length >= 20) &&
    (decision !== "legal_hold" || (holdScope.trim().length >= 20 && releaseCriteria.trim().length >= 20)) &&
    !(decision === "no_retention_required" && r.status === "hold") &&
    !(decision === "financial_review" && r.status === "hold") &&
    !(decision === "release_hold" && r.status !== "hold");
  const destructive = decision === "no_retention_required";

  const run = async () => {
    setError(""); setResult("");
    try {
      const res = await proc.mutateAsync({ id: r.id, data: { decision, confirmation: "REVIEWED",
        reason: reason.trim(), reviewAt: ["legal_hold", "financial_review"].includes(decision) ? new Date(`${reviewDay}T23:59:59+05:30`).toISOString() : undefined,
        holdScope: decision === "legal_hold" ? holdScope.trim() : undefined,
        holdReleaseCriteria: decision === "legal_hold" ? releaseCriteria.trim() : undefined,
        tenancyResolution: resolution.trim() || undefined } });
      setResult(res.status === "completed" ? `Erasure completed${res.completedAt ? ` ${fmt(res.completedAt)}` : ""}.` : `Status is now ${res.status}. Not erased yet.`);
      setTyped(""); setArmed(false);
      await queryClient.invalidateQueries({ queryKey: getListDeletionRequestsQueryKey() });
    } catch (e) {
      const status = e && typeof e === "object" && "status" in e ? (e as { status: unknown }).status : undefined;
      setError(errorText(e, status === 409 ? "Review is required before erasure." : "Could not process this request. Try again."));
    }
  };

  return <View style={{ gap: 10 }}>
    <Meta r={r} />
    <Chips label="Decision" value={decision} onChange={(v) => { setDecision(v); setArmed(false); setReason(""); }} options={[
      { value: "legal_hold", label: "Legal hold" },
      { value: "release_hold", label: "Release hold" },
      { value: "financial_review", label: "Restrict for financial review" },
      { value: "no_retention_required", label: "No retention required" },
    ]} />
    {destructive
      ? <Notice tone="warn" text="Irreversible for eligible accounts without financial records. Financial records block erasure while adviser rules are pending. A review note cannot bypass that protection. Confirm lawful clearance and export/handover before erasing eligible personal data." />
      : decision === "financial_review" ? <Notice tone="warn" text="Closes ordinary workspace access without deleting data. This is a pending administrative review, not completed deletion or a legal hold. Specify a responsible review date; obtain adviser clearance promptly. Billing is not automatically cancelled." />
      : <Notice text={decision === "release_hold" ? "Document why the hold is no longer necessary. Release does not erase records or restore ordinary product access; a separate lawful clearance is required." : "Identify an established lawful obligation, not possible future usefulness. You are recorded as the responsible authorised administrator. Overdue dates require review, not automatic erasure or indefinite extension."} />}
    <Text style={[styles.meta, { color: colors.foreground }]}>Reason / legal basis or release decision (20–1000 characters; no KYC numbers)</Text>
    <TextInput testID={`hold-reason-${r.id}`} accessibilityLabel="Legal reason or documented release decision" multiline maxLength={1000} value={reason} onChangeText={setReason}
      style={[styles.input, { color: colors.foreground, backgroundColor: colors.card, borderColor: colors.border }]} />
    {decision === "legal_hold" ? <>
      <Text style={[styles.meta, { color: colors.foreground }]}>Hold scope/categories and minimum data covered (20–1000 characters)</Text>
      <TextInput accessibilityLabel="Hold scope and minimum data" multiline maxLength={1000} value={holdScope} onChangeText={setHoldScope}
        style={[styles.input, { color: colors.foreground, backgroundColor: colors.card, borderColor: colors.border }]} />
      <Text style={[styles.meta, { color: colors.foreground }]}>Criteria for releasing this hold (20–1000 characters)</Text>
      <TextInput accessibilityLabel="Hold release criteria" multiline maxLength={1000} value={releaseCriteria} onChangeText={setReleaseCriteria}
        style={[styles.input, { color: colors.foreground, backgroundColor: colors.card, borderColor: colors.border }]} />
    </> : null}
    {["legal_hold", "financial_review"].includes(decision) ? <>
      <Text style={[styles.meta, { color: colors.foreground }]}>Next review date, YYYY-MM-DD (end of day India time)</Text>
      <TextInput testID={`hold-review-date-${r.id}`} accessibilityLabel="Hold next review date" value={reviewDay} onChangeText={setReviewDay} placeholder="YYYY-MM-DD" placeholderTextColor={colors.mutedForeground}
        style={[styles.input, { color: colors.foreground, backgroundColor: colors.card, borderColor: colors.border }]} />
    </> : null}
    {destructive ? <>
      {r.status === "hold" ? <Notice tone="warn" text="Release this hold with a documented decision before choosing erasure." /> : null}
      <Text style={[styles.meta, { color: colors.foreground }]}>Active-tenancy resolution: verified secure export/handover reference, or case-specific lawful reason no retention is necessary. Required if any tenancy is active/unconfirmed.</Text>
      <TextInput testID={`tenancy-resolution-${r.id}`} accessibilityLabel="Active tenancy lawful resolution" multiline maxLength={1000} value={resolution} onChangeText={setResolution}
        style={[styles.input, { color: colors.foreground, backgroundColor: colors.card, borderColor: colors.border }]} />
    </> : null}
    <TextInput testID={`deletion-review-input-${r.id}`} accessibilityLabel="Type REVIEWED to confirm" value={typed}
      onChangeText={(t) => { setTyped(t); setError(""); }} autoCapitalize="characters" autoCorrect={false}
      placeholder="Type REVIEWED" placeholderTextColor={colors.mutedForeground}
      style={[styles.input, { backgroundColor: colors.card, borderColor: valid ? colors.primary : colors.border, color: colors.foreground }]} />
    <ErrorLine text={error} />
    {result ? <Text accessibilityRole="alert" style={[styles.ok, { color: colors.foreground }]}>{result}</Text> : null}
    {destructive && !armed
      ? <Button testID={`deletion-arm-${r.id}`} label="Continue to erase" icon="alert-triangle" variant="danger" disabled={!valid} onPress={() => setArmed(true)} />
      : <>
        <Button testID={`deletion-process-${r.id}`} label={destructive ? "Erase permanently" : decision === "release_hold" ? "Release hold with decision" : "Apply / review legal hold"} icon={destructive ? "trash-2" : "lock"}
          variant={destructive ? "danger" : "primary"} busy={proc.isPending} disabled={!valid} onPress={run} />
        {armed ? <Button label="Cancel" icon="x" variant="soft" disabled={proc.isPending} onPress={() => setArmed(false)} /> : null}
      </>}
  </View>;
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 15, padding: 14, gap: 4 },
  k: { fontSize: 10, fontWeight: "700", letterSpacing: 1.2 },
  v: { fontSize: 13, fontWeight: "700" },
  meta: { fontSize: 11 },
  ok: { fontSize: 12, fontWeight: "600" },
  input: { minHeight: 46, borderRadius: 13, borderWidth: 1.5, paddingHorizontal: 13, fontSize: 14, letterSpacing: 1 },
});
