import { Feather } from "@expo/vector-icons";
import { useQueryClient } from "@tanstack/react-query";
import {
  getListTenantPrivacyCasesQueryKey,
  getReviewedTenantDocument,
  useGetAccountProfile,
  useListTenantPrivacyCases,
  useReviewTenantPrivacyCase,
  useScanDocumentReviews,
} from "@workspace/api-client-react";
import type { TenantPrivacyCase, TenantPrivacyReviewInput, TenantPrivacyReviewInputDecision } from "@workspace/api-client-react";
import React, { useState } from "react";
import { Linking, Platform, RefreshControl, StyleSheet, Text, View } from "react-native";
import { Button, Chips, Empty, ErrorLine, ErrorState, Field, Hero, Loading, Notice, Page, SectionTitle, isDate } from "@/components/manage/kit";
import { methodLabel } from "@/components/manage/ConsentEvidence";
import { privacyErrorText } from "@/lib/cloudDocuments";
import { useColors } from "@/hooks/useColors";

const fmt = (d?: string | null) => d ? new Date(d).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "";
const DRAIN_MS = 10 * 60 * 1000;

export default function TenantPrivacyAdminScreen() {
  const profile = useGetAccountProfile();
  const isOwner = profile.data?.role === "owner";
  const q = useListTenantPrivacyCases({ query: { enabled: isOwner, queryKey: getListTenantPrivacyCasesQueryKey() } });
  const queryClient = useQueryClient();
  const scan = useScanDocumentReviews();
  const [scanNote, setScanNote] = useState("");
  const [cursor, setCursor] = useState<string | null>(null);
  const [scanError, setScanError] = useState("");

  if (profile.isLoading) return <Loading />;
  if (profile.isError) return <ErrorState message={privacyErrorText(profile.error, "Could not confirm your role.")} onRetry={() => profile.refetch()} />;
  if (!isOwner) return <Page><Empty icon="lock" title="Owner access only" copy="Tenant privacy review is limited to the app owner." /></Page>;
  if (q.isLoading) return <Loading />;
  if (q.isError || !q.data) return <ErrorState message={privacyErrorText(q.error, "Could not load tenant privacy cases.")} onRetry={() => q.refetch()} />;

  const open = q.data.filter(c => c.status !== "completed");
  const done = q.data.filter(c => c.status === "completed");

  const runScan = async () => {
    setScanError(""); setScanNote("");
    try {
      const r = await scan.mutateAsync({ data: cursor ? { after: cursor } : {} });
      const next = r.nextCursor ?? null;
      setCursor(next);
      setScanNote(`${r.queued ? `${r.queued} document${r.queued === 1 ? "" : "s"} queued for manual review in this batch.` : "No documents in this batch needed review."} ${next ? "More documents remain: scan the next batch." : "Scan reached the end of the list."}`);
      await queryClient.invalidateQueries({ queryKey: getListTenantPrivacyCasesQueryKey() });
    } catch (e) { setScanError(privacyErrorText(e, "Scan failed.")); }
  };

  return (
    <Page refresh={<RefreshControl refreshing={q.isRefetching} onRefresh={() => q.refetch()} />}>
      <Hero eyebrow="APP OWNER" title="Tenant privacy review" copy="Decide tenant and document erasure requests with a documented basis. Nothing here is deleted automatically." icon="shield" />
      <Notice tone="warn" text="Manual review is available. No automatic deletion schedule is enabled, and the 30-day policy is disabled. Agreement expiry is not treated as move-out. Consent evidence is landlord-reported, not verified." />
      <Notice text="This bounded queue shows the first 100 cases, with the oldest pending cases first. Completed cases keep only unlinked metadata." />
      <View style={{ gap: 8 }}>
        <Button label={cursor ? "Scan next batch" : "Scan for documents due review"} icon="search" variant="soft" busy={scan.isPending} onPress={runScan} testID="scan-document-reviews" />
        {cursor ? <Button label="Restart scan from the beginning" icon="rotate-ccw" variant="soft" disabled={scan.isPending} onPress={() => { setCursor(null); setScanNote("Scan reset. The next scan starts from the first document."); }} testID="reset-scan" /> : null}
        <Text style={{ fontSize: 11, lineHeight: 16, color: "#6B7774" }}>Scans run in batches of up to 250 documents and only queue items for manual review. Nothing is erased by a scan.</Text>
        {scanNote ? <Text style={{ fontSize: 12, color: "#39715F", fontWeight: "600" }}>{scanNote}</Text> : null}
        <ErrorLine text={scanError} />
      </View>
      <SectionTitle title={`Open (${open.length})`} />
      {open.length === 0 ? <Empty icon="check-circle" title="No open cases" copy="Tenant deletion requests and withdrawn documents will appear here." /> : open.map(c => <CaseCard key={c.id} c={c} />)}
      {done.length ? <SectionTitle title={`Completed (${done.length})`} /> : null}
      {done.map(c => <CaseSummary key={c.id} c={c} />)}
    </Page>
  );
}

function CaseSummary({ c }: { c: TenantPrivacyCase }) {
  const colors = useColors();
  const overdue = c.reviewAt && new Date(c.reviewAt).getTime() < Date.now();
  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]} testID={`privacy-case-${c.id}`}>
      <View style={styles.head}>
        <Text style={[styles.status, { color: c.status === "hold" ? "#B07A2A" : c.status === "processing" ? colors.primary : colors.mutedForeground }]}>{c.status.toUpperCase()} · {c.scope.toUpperCase()}</Text>
        <Text style={[styles.meta, { color: colors.mutedForeground }]}>{c.reasonCode}</Text>
      </View>
      <Text style={[styles.v, { color: colors.foreground }]} selectable>{c.scope === "tenant" ? `Tenant ${c.tenantId ?? "unknown"}` : `Document ${c.documentId ?? "unknown"}`}</Text>
      <Text style={[styles.meta, { color: colors.mutedForeground }]}>Requested {fmt(c.requestedAt)}{c.processingAt ? ` · Processing ${fmt(c.processingAt)}` : ""}{c.completedAt ? ` · Completed ${fmt(c.completedAt)}` : ""}</Text>
      {c.reviewAt ? <Text style={[styles.meta, { color: overdue ? colors.destructive : colors.foreground, fontWeight: "600" }]}>{overdue ? "OVERDUE REVIEW" : "Review due"}: {fmt(c.reviewAt)}</Text> : null}
      {c.reason ? <Text style={[styles.meta, { color: colors.foreground }]}>Reason: {c.reason}</Text> : null}
      {c.reviewPurpose ? <Text style={[styles.meta, { color: colors.foreground }]}>Review purpose: {c.reviewPurpose}</Text> : null}
      {c.tenancyResolution ? <Text style={[styles.meta, { color: colors.foreground }]}>Tenancy resolution: {c.tenancyResolution}</Text> : null}
      {c.legalBasis ? <Text style={[styles.meta, { color: colors.foreground }]}>Legal basis: {c.legalBasis}</Text> : null}
      {c.releaseDecision ? <Text style={[styles.meta, { color: colors.foreground }]}>Release decision: {c.releaseDecision}</Text> : null}
      {c.documents.map(d => (
        <Text key={d.id} style={[styles.meta, { color: colors.mutedForeground }]}>{d.kind} · {d.consentStatus}{d.method ? ` · ${methodLabel(d.method)}` : ""}{d.validUntil ? ` · until ${d.validUntil}` : ""}{d.reviewDue ? " · review due" : ""}</Text>
      ))}
    </View>
  );
}

const DECISIONS: { value: TenantPrivacyReviewInputDecision; label: string }[] = [
  { value: "record_review_purpose", label: "Record purpose" },
  { value: "hold", label: "Hold" },
  { value: "release_hold", label: "Release" },
  { value: "close_review", label: "Close review" },
  { value: "approve_erasure", label: "Approve erasure" },
];

function CaseCard({ c }: { c: TenantPrivacyCase }) {
  const colors = useColors();
  const queryClient = useQueryClient();
  const review = useReviewTenantPrivacyCase();
  const [decision, setDecision] = useState<TenantPrivacyReviewInputDecision>(c.status === "hold" ? "release_hold" : "record_review_purpose");
  const [reason, setReason] = useState("");
  const [legalBasis, setLegalBasis] = useState("");
  const [reviewDate, setReviewDate] = useState("");
  const [releaseDecision, setReleaseDecision] = useState("");
  const [tenancyResolution, setTenancyResolution] = useState("");
  const [armed, setArmed] = useState(false);
  const [error, setError] = useState("");
  const [openError, setOpenError] = useState("");
  const [opening, setOpening] = useState<string | null>(null);

  const drainUntil = c.status === "processing" && c.processingAt ? new Date(c.processingAt).getTime() + DRAIN_MS : 0;
  const draining = drainUntil > Date.now();
  const canOpenReviewed = Boolean(c.reviewPurpose && c.legalBasis) && c.status !== "processing" && c.status !== "completed";

  const build = (): TenantPrivacyReviewInput | string => {
    if (reason.trim().length < 10) return "Reason must be at least 10 characters.";
    const data: TenantPrivacyReviewInput = { decision, reason: reason.trim() };
    if (decision === "approve_erasure" || decision === "record_review_purpose" || decision === "close_review") {
      if (legalBasis.trim().length < 10) return "Legal basis must be at least 10 characters.";
      data.legalBasis = legalBasis.trim();
    }
    if (decision === "approve_erasure" && c.scope === "tenant" && tenancyResolution.trim()) {
      if (tenancyResolution.trim().length < 10) return "Tenancy resolution must be at least 10 characters.";
      data.tenancyResolution = tenancyResolution.trim();
    }
    if (decision === "hold") {
      if (!isDate(reviewDate.trim())) return "Review date must be YYYY-MM-DD.";
      const at = new Date(`${reviewDate.trim()}T09:00:00`);
      if (at.getTime() <= Date.now()) return "Review date must be in the future.";
      data.reviewAt = at.toISOString();
    }
    if (decision === "release_hold") {
      if (releaseDecision.trim().length < 10) return "Document the release decision (at least 10 characters).";
      data.releaseDecision = releaseDecision.trim();
    }
    return data;
  };

  const submit = async () => {
    const data = build();
    if (typeof data === "string") return setError(data);
    if (decision === "approve_erasure" && !armed) { setArmed(true); return; }
    setError("");
    try {
      await review.mutateAsync({ id: c.id, data });
      setArmed(false); setReason(""); setLegalBasis(""); setReviewDate(""); setReleaseDecision(""); setTenancyResolution("");
      await queryClient.invalidateQueries({ queryKey: getListTenantPrivacyCasesQueryKey() });
      if (c.tenantId) await queryClient.invalidateQueries({ predicate: (query) => String(query.queryKey[0] ?? "").includes(c.tenantId as string) || String(query.queryKey[0] ?? "").includes("/api/tenants") });
    } catch (e) {
      setArmed(false);
      setError(privacyErrorText(e, "Review could not be recorded."));
    }
  };

  const openReviewed = async (documentId: string) => {
    setOpenError(""); setOpening(documentId);
    try {
      const { url } = await getReviewedTenantDocument(c.id, documentId);
      if (Platform.OS === "web") window.open(url, "_blank", "noopener");
      else await Linking.openURL(url);
    } catch (e) { setOpenError(privacyErrorText(e, "Reviewed copy could not be opened.")); }
    finally { setOpening(null); }
  };

  return (
    <View style={{ gap: 10 }}>
      <CaseSummary c={c} />
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        {c.status === "processing" ? (
          <Notice tone="warn" text={draining ? `Processing: open document links are draining until ${fmt(new Date(drainUntil).toISOString())}. Retry approval after that.` : "Processing: link drain window has passed. Retry approval to continue erasure."} />
        ) : null}
        {c.documents.length ? <>
          <Text style={[styles.k, { color: colors.mutedForeground }]}>REVIEWED ACCESS</Text>
          <Text style={[styles.meta, { color: colors.mutedForeground }]}>{canOpenReviewed ? "Links expire after 120 seconds and every access is logged." : c.status === "processing" || c.status === "completed" ? "Documents cannot be opened once erasure is processing or complete." : c.status === "hold" ? "Held cases also need an explicit review purpose and legal basis. Recording one does not release the hold." : "Record a review purpose and legal basis before opening any document."}</Text>
          {c.documents.map(d => (
            <Button key={d.id} label={`Open ${d.kind}`} icon="eye" variant="soft" disabled={!canOpenReviewed} busy={opening === d.id} onPress={() => openReviewed(d.id)} testID={`open-reviewed-${d.id}`} />
          ))}
          <ErrorLine text={openError} />
        </> : null}
        <Chips label="Decision" options={DECISIONS} value={decision} onChange={v => { setDecision(v); setArmed(false); setError(""); }} />
        <Field label="Reason (owner-private)" value={reason} onChangeText={setReason} multiline placeholder="Why this decision is being made" />
        {decision === "approve_erasure" || decision === "record_review_purpose" ? <Field label="Legal basis" value={legalBasis} onChangeText={setLegalBasis} multiline placeholder="Lawful basis relied on" /> : null}
        {decision === "approve_erasure" && c.scope === "tenant" ? <>
          <Notice tone="warn" text="Erasing an active or unconfirmed tenancy needs a documented lawful handover or resolution. Records linked to payments or deposits, and device-only documents, stay blocked until resolved with support." />
          <Field label="Tenancy resolution" value={tenancyResolution} onChangeText={setTenancyResolution} multiline placeholder="e.g. move-out confirmed and deposit settled on..." hint="Required by the server for active or unconfirmed tenancies (10+ characters)." />
        </> : null}
        {decision === "close_review" ? <Notice text="Closes a document review without deleting. Allowed only when fresh consent is granted, not expired, and the tenancy is active. Withdrawn, held or inactive/expired cases cannot be closed this way." /> : null}
        {decision === "hold" ? <Field label="Next review date" value={reviewDate} onChangeText={setReviewDate} placeholder="YYYY-MM-DD" hint="Must be in the future." /> : null}
        {decision === "release_hold" ? <Field label="Release decision" value={releaseDecision} onChangeText={setReleaseDecision} multiline placeholder="What changed and why the hold ends" /> : null}
        {armed ? <View style={[styles.warn, { borderColor: colors.destructive }]}>
          <Feather name="alert-triangle" size={14} color={colors.destructive} />
          <Text style={[styles.meta, { color: colors.foreground, flex: 1 }]}>Approving starts erasure after open links drain (about 10 minutes). Tap again to confirm.</Text>
        </View> : null}
        <ErrorLine text={error} />
        <Button label={armed ? "Confirm approval" : decision === "approve_erasure" && c.status === "processing" ? "Retry approval" : "Record decision"} icon="check" variant={decision === "approve_erasure" ? "danger" : "primary"} busy={review.isPending} disabled={decision === "release_hold" && c.status !== "hold"} onPress={submit} testID={`review-case-${c.id}`} />
        {decision === "record_review_purpose" && c.status === "hold" ? <Text style={[styles.meta, { color: colors.mutedForeground }]}>The hold, its reason and review date stay in place.</Text> : null}
        {decision === "release_hold" && c.status !== "hold" ? <Text style={[styles.meta, { color: colors.mutedForeground }]}>Only cases on hold can be released.</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 16, padding: 14, gap: 8 },
  head: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  status: { fontSize: 10, fontWeight: "700", letterSpacing: 0.8 },
  k: { fontSize: 10, fontWeight: "700", letterSpacing: 0.8 },
  v: { fontSize: 13, fontWeight: "600" },
  meta: { fontSize: 11, lineHeight: 16 },
  warn: { borderWidth: 1, borderRadius: 12, padding: 10, flexDirection: "row", gap: 8, alignItems: "center" },
});
