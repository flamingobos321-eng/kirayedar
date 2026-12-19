import { useAuth, useClerk } from "@clerk/expo";
import { useQueryClient } from "@tanstack/react-query";
import { getGetDeletionRequestQueryKey, useGetAccountProfile, useGetDeletionRequest, useRequestAccountDeletion, useGetDeletionTenancies, exportDeletionRecords } from "@workspace/api-client-react";
import { useRouter } from "expo-router";
import React, { useState } from "react";
import { RefreshControl, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { savePrivateExport } from "@/lib/privacyExport";
import { Button, ErrorLine, ErrorState, Hero, Loading, Notice, Page, SectionTitle, errorText } from "@/components/manage/kit";
import { useColors } from "@/hooks/useColors";
import { clearDeviceAndSignOut } from "@/lib/deviceCleanup";

const PHRASE = "DELETE MY ACCOUNT";
const STATUS: Record<string, { label: string; copy: string }> = {
  requested: { label: "Deletion requested", copy: "Eligible notebook records are due for deletion within 30 days of confirmed account closure. This request is not proof that deletion is complete." },
  financial_review: { label: "Specific retention review pending", copy: "Workspace access is closed while a recorded exception is reviewed. Ordinary rent, deposit and expense notes do not create a platform financial hold. Records have not been erased. You can still stop renewal in Plans." },
  hold: { label: "Specific retention exception", copy: "Deletion is paused for a recorded exception. Contact support for the reason and next review date." },
  processing: { label: "Deletion in progress", copy: "Access is restricted while existing file links expire and records are safely removed. Completion will be shown only after cleanup succeeds." },
  completed: { label: "Completed", copy: "Your account deletion was completed." },
};
const fmt = (d?: string | null) => d ? new Date(d).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "";

export default function AccountDeletionScreen() {
  const colors = useColors();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { userId } = useAuth();
  const { signOut } = useClerk();
  const q = useGetDeletionRequest({ query: { refetchInterval: 15000 } });
  const profile = useGetAccountProfile();
  const request = useRequestAccountDeletion();
  const canReviewTenancies = q.isSuccess && (!q.data?.request || q.data.request.status === "requested");
  const tenancies = useGetDeletionTenancies({ query: { staleTime: 0, enabled: canReviewTenancies } });
  const [acknowledged, setAcknowledged] = useState(false);
  const [exportConsent, setExportConsent] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportMessage, setExportMessage] = useState("");
  const [typed, setTyped] = useState("");
  const [error, setError] = useState("");
  const [clearing, setClearing] = useState(false);
  const [clearError, setClearError] = useState("");

  if (q.isLoading) return <Loading />;
  if (q.isError || !q.data) return <ErrorState message="Could not load your deletion status." onRetry={() => q.refetch()} />;
  const existing = q.data.request;
  const info = existing ? STATUS[existing.status] ?? { label: existing.status, copy: "" } : null;

  const submit = async () => {
    setError("");
    if (typed.trim() !== PHRASE) { setError(`Type ${PHRASE} exactly to continue.`); return; }
    try {
      const res = await request.mutateAsync({ data: { confirmation: PHRASE, activeTenanciesAcknowledged: acknowledged } });
      queryClient.setQueryData(getGetDeletionRequestQueryKey(), res);
      setTyped("");
    } catch (e) { setError(errorText(e, "Could not submit your request. Try again.")); }
  };

  const exportData = async (tenantId?: string) => {
    setExporting(true); setExportMessage(""); setError("");
    try {
      const blob = await exportDeletionRecords({ confirmation: "EXPORT PRIVATE DATA", tenantId }, { responseType: "blob" });
      await savePrivateExport(blob);
      setExportMessage("Export prepared. Verify the saved archive and its documents before confirming any handover. Cancelling sharing does not save a copy.");
    } catch (e) { setError(errorText(e, "Export failed; nothing was erased.")); }
    finally { setExporting(false); }
  };

  const clearDevice = async () => {
    setClearing(true); setClearError("");
    try { await clearDeviceAndSignOut({ userId, queryClient, signOut }); router.replace("/(auth)/sign-in"); }
    catch (e) { setClearError(errorText(e, "Could not clear this device. Try again.")); }
    finally { setClearing(false); }
  };

  return (
    <Page refresh={<RefreshControl refreshing={q.isRefetching} onRefresh={() => q.refetch()} />}>
      <Hero eyebrow="ACCOUNT" title="Delete my notebook account" copy="Export anything you need first. Confirming deletion starts the 30-day workflow for eligible records and stored files." icon="user-x" />
      {q.data.message ? <Notice text={q.data.message} /> : null}
      {canReviewTenancies && tenancies.isError ? <ErrorState message="Tenancy review could not load. Do not proceed until it is available." onRetry={() => tenancies.refetch()} /> : null}
      {canReviewTenancies && tenancies.data ? <>
        <SectionTitle title="Tenancies and documents" />
        <Notice tone={tenancies.data.activeCount > 0 ? "warn" : undefined} text={`${tenancies.data.activeCount} active or unconfirmed tenancies. Export any records you need before closing this account. An agreement end date alone does not confirm that a tenant moved out.`} />
        {tenancies.data.tenants.map(t => <Text key={t.id} style={[styles.copy, { color: colors.foreground }]}>{t.name} · {t.active ? "Active / move-out unconfirmed" : "Move-out recorded"} · {t.documentCount} document references</Text>)}
        {!existing && tenancies.data.activeCount > 0 ? <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Switch testID="deletion-tenancy-ack" accessibilityLabel="Acknowledge active tenancy consequences" value={acknowledged} onValueChange={setAcknowledged} />
          <Text style={[styles.copy, { flex: 1, color: colors.foreground }]}>I understand that closing this account will remove its eligible tenancy records and stored documents.</Text>
        </View> : null}
      </> : null}
      {profile.data?.role === "landlord" ? <Button testID="deletion-open-plans" label="Open Plans to stop renewal" icon="layers" variant="soft" onPress={() => router.push("/(tabs)/plans")} /> : null}
      {existing && info ? (
        <View testID="deletion-status" accessible accessibilityLabel={`Status: ${info.label}`} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.k, { color: colors.mutedForeground }]}>STATUS</Text>
          <Text style={[styles.v, { color: colors.foreground }]}>{info.label}</Text>
          <Text style={[styles.copy, { color: colors.foreground }]}>{info.copy}</Text>
          <Text style={[styles.meta, { color: colors.mutedForeground }]}>Requested {fmt(existing.createdAt)}</Text>
          {existing.holdReviewAt ? <Text style={[styles.copy, { color: colors.foreground }]}>Next legal-hold review: {fmt(existing.holdReviewAt)}. Contact support for the applicable reason or exception.</Text> : null}
          {existing.financialReviewAt ? <Text testID="financial-review-date" style={[styles.copy, { color: colors.foreground }]}>{new Date(existing.financialReviewAt).getTime() < Date.now() ? "Financial review overdue" : "Next financial-retention review"}: {fmt(existing.financialReviewAt)}. Contact support for an update.</Text> : null}
          {existing.status === "completed" && existing.completedAt ? <Text style={[styles.meta, { color: colors.mutedForeground }]}>Completed {fmt(existing.completedAt)}</Text> : null}
          <Text style={[styles.meta, { color: colors.mutedForeground }]}>Reference {existing.id}</Text>
        </View>
      ) : (
        <>
          <SectionTitle title="Before you request" />
          <Notice tone="warn" text="Cancel any paid renewal first from Plans. A deletion request does not stop store or provider billing." />
          <Notice text="Specific retention exceptions may delay some records. A request does not cancel an App Store or Google Play subscription." />
          <View style={{ gap: 6 }}>
            <Text nativeID="deletion-label" style={[styles.label, { color: colors.foreground }]}>Type {PHRASE} to confirm</Text>
            <TextInput testID="deletion-confirm-input" accessibilityLabel={`Type ${PHRASE} to confirm`} accessibilityLabelledBy="deletion-label"
              value={typed} onChangeText={(t) => { setTyped(t); setError(""); }} autoCapitalize="characters" autoCorrect={false}
              placeholder={PHRASE} placeholderTextColor={colors.mutedForeground}
              style={[styles.input, { backgroundColor: colors.card, borderColor: typed.trim() === PHRASE ? colors.primary : colors.border, color: colors.foreground }]} />
          </View>
          <ErrorLine text={error} />
          <Button testID="deletion-submit" label="Submit deletion request" icon="send" variant="danger" busy={request.isPending} disabled={typed.trim() !== PHRASE || !tenancies.data || (tenancies.data.activeCount > 0 && !acknowledged)} onPress={submit} />
        </>
      )}
      {existing?.status === "requested" ? <>
        <Notice text={`Target deletion date: ${fmt(new Date(new Date(existing.createdAt).getTime() + 30 * 86400000).toISOString())}. Cleanup is not complete until its status says Completed.`} />
        <SectionTitle title="Secure export before erasure" />
        <Notice tone="warn" text="Exports contain sensitive personal information. Save to a trusted location and hand over only through an authorised secure channel. This is a .tar.gz archive containing records.json and document files. Exporting does not authorise retention or prove recipient handover." />
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Switch accessibilityLabel="Confirm private export responsibility" value={exportConsent} onValueChange={setExportConsent} />
          <Text style={[styles.copy, { flex: 1, color: colors.foreground }]}>I will protect the exported copy and verify the handover.</Text>
        </View>
        <Button testID="deletion-export-records" label="Export all rental records" icon="download" disabled={!exportConsent || exporting} onPress={() => exportData()} />
        {tenancies.data?.tenants.map(t => <Button key={t.id} testID={`deletion-export-${t.id}`} label={`Export ${t.name} and documents`} icon="download" variant="soft" disabled={!exportConsent || exporting} onPress={() => exportData(t.id)} />)}
        {exporting ? <Text style={{ color: colors.foreground }}>Preparing private export…</Text> : null}
        {exportMessage ? <Notice text={exportMessage} /> : null}
        <ErrorLine text={error} />
      </> : null}
      <SectionTitle title="This device" />
      <Text style={[styles.copy, { color: colors.mutedForeground }]}>Removes your local document references and reminder settings from this phone, cancels reminders, and signs you out. Server records are not affected.</Text>
      <ErrorLine text={clearError} />
      <Button testID="deletion-clear-device" label="Clear this device and sign out" icon="log-out" variant="soft" busy={clearing} onPress={clearDevice} />
    </Page>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 16, padding: 16, gap: 5 },
  k: { fontSize: 10, fontWeight: "700", letterSpacing: 1.2 },
  v: { fontSize: 18, fontWeight: "700" },
  copy: { fontSize: 13, lineHeight: 19 },
  meta: { fontSize: 11 },
  label: { fontSize: 12, fontWeight: "600" },
  input: { minHeight: 48, borderRadius: 13, borderWidth: 1.5, paddingHorizontal: 13, fontSize: 14, letterSpacing: 1 },
});
