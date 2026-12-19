import { Feather } from "@expo/vector-icons";
import { Link, Stack, useLocalSearchParams, useRouter } from "expo-router";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import {
  getGetTenantPrivacyQueryKey,
  getListTenantPrivacyCasesQueryKey,
  getListTenantsQueryKey,
  useAttestDocumentConsent,
  useDeleteTenant,
  useGetManagement,
  useGetTenantPrivacy,
  useListTenants,
  useWithdrawDocumentConsent,
} from "@workspace/api-client-react";
import type { PrivacyDocument, TenantPrivacyCase } from "@workspace/api-client-react";
import { openCloudDocument, privacyErrorText } from "@/lib/cloudDocuments";
import { ConsentDraft, ConsentPanel, emptyConsentDraft, methodLabel, toConsentInput } from "@/components/manage/ConsentEvidence";
import { Button, ErrorLine } from "@/components/manage/kit";
import { useColors } from "@/hooks/useColors";
import { TenantDocument, useTenantDocuments } from "@/state/tenants";

export default function TenantDetailScreen() {
  const colors = useColors();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { id } = useLocalSearchParams<{ id: string }>();
  const tenantsQuery = useListTenants();
  const deleteMutation = useDeleteTenant();
  const managementQuery = useGetManagement();
  const { documentsByTenant } = useTenantDocuments();
  const privacyQuery = useGetTenantPrivacy(id ?? "", { query: { enabled: Boolean(id), queryKey: getGetTenantPrivacyQueryKey(id ?? "") } });
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const tenant = tenantsQuery.data?.tenants.find((item) => item.id === id);
  const localDocuments = documentsByTenant[id] ?? [];
  const documents =
    tenant?.documents.map((document) => ({
      ...document,
      uri: localDocuments.find((local) => local.kind === document.kind)?.uri,
    })) ?? [];

  if (tenantsQuery.isPending) {
    return <View style={[styles.notFound, { backgroundColor: colors.background }]}><ActivityIndicator color={colors.primary} /></View>;
  }
  if (tenantsQuery.isError || !tenant) {
    return (
      <View style={[styles.notFound, { backgroundColor: colors.background }]}>
        <Feather name="user-x" size={28} color={colors.mutedForeground} />
        <Text style={[styles.notFoundText, { color: colors.foreground }]}>Tenant not found</Text>
        <Pressable onPress={() => router.replace("/(tabs)/tenants")}><Text style={[styles.back, { color: colors.primary }]}>Back to tenants</Text></Pressable>
      </View>
    );
  }

  const privacyDocs = privacyQuery.data?.documents ?? [];
  const cases = privacyQuery.data?.cases ?? [];
  const tenantCase = cases.find((c) => c.scope === "tenant" && c.status !== "completed");

  // Deletion is a review request: records and local references stay until the owner decides.
  const requestDeletionReview = async () => {
    setDeleteBusy(true);
    setDeleteError("");
    try {
      const result = await deleteMutation.mutateAsync({ id: tenant.id });
      setConfirmDelete(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: getGetTenantPrivacyQueryKey(tenant.id) }),
        queryClient.invalidateQueries({ queryKey: getListTenantPrivacyCasesQueryKey() }),
        queryClient.invalidateQueries({ queryKey: getListTenantsQueryKey() }),
      ]);
      Alert.alert(
        "Deletion review requested",
        result.status === "completed"
          ? "The review is recorded as completed."
          : "Tenant records are retained while the request is reviewed. Nothing has been erased yet.",
      );
    } catch (e) {
      setDeleteError(privacyErrorText(e, "Could not request deletion review."));
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <>
      <Stack.Screen options={{ title: tenant.name, headerBackTitle: "Tenants" }} />
      <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.page}>
        <View style={[styles.hero, { backgroundColor: colors.foreground }]}>
          <View style={styles.heroTop}>
            <View style={styles.avatar}><Text style={styles.initial}>{tenant.name.trim().slice(0, 1).toUpperCase()}</Text></View>
            <Link href={{ pathname: "/tenant/form", params: { id: tenant.id } }} asChild>
              <Pressable testID="edit-tenant" style={styles.editButton}><Feather name="edit-2" size={14} color="#fff" /><Text style={styles.editText}>Edit</Text></Pressable>
            </Link>
          </View>
          <Text style={styles.heroName}>{tenant.name}</Text>
          <Text style={styles.heroPhone}>{tenant.phone || "No phone number saved"}</Text>
        </View>

        <View style={styles.moneyRow}>
          <View style={[styles.moneyCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.moneyLabel, { color: colors.mutedForeground }]}>MONTHLY RENT</Text>
            <Text style={[styles.moneyValue, { color: colors.foreground }]}>₹{tenant.rent.toLocaleString("en-IN")}</Text>
          </View>
          <View style={[styles.moneyCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.moneyLabel, { color: colors.mutedForeground }]}>DEPOSIT</Text>
            <Text style={[styles.moneyValue, { color: colors.foreground }]}>₹{tenant.deposit.toLocaleString("en-IN")}</Text>
          </View>
        </View>

        <View style={[styles.detailsCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Rental timeline</Text>
          <InfoRow label="Move-in date" value={tenant.moveInDate || "Not added"} colors={colors} />
          <InfoRow label="Confirmed move-out" value={tenant.moveOutDate || "Active / not confirmed"} colors={colors} />
          <View style={[styles.divider, { backgroundColor: colors.border }]} />
          <InfoRow label="Agreement date" value={tenant.agreementDate || "Not added"} colors={colors} />
          <View style={[styles.divider, { backgroundColor: colors.border }]} />
          <InfoRow label="Rent due day" value={tenant.rentDueDay ? `Day ${tenant.rentDueDay} of each month` : "Not set"} colors={colors} />
          <View style={[styles.divider, { backgroundColor: colors.border }]} />
          <InfoRow label="Lease ends" value={tenant.leaseEndDate || "Not added"} colors={colors} />
          <View style={[styles.divider, { backgroundColor: colors.border }]} />
          <InfoRow label="Property" value={managementQuery.data?.records.find((record) => record.kind === "properties" && record.id === tenant.propertyId)?.name ?? "Not linked"} colors={colors} />
        </View>

        <Pressable testID="tenant-payments" onPress={() => router.push({ pathname: "/manage/payments", params: { tenantId: tenant.id } })} style={[styles.docRow, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={[styles.docIcon, { backgroundColor: colors.secondary }]}><Feather name="credit-card" size={16} color={colors.foreground} /></View>
          <View style={{ flex: 1 }}><Text style={[styles.docKind, { color: colors.foreground }]}>Rent payments</Text><Text style={[styles.docName, { color: colors.mutedForeground }]}>Record or edit payments for {tenant.name}</Text></View>
          <Feather name="chevron-right" size={16} color={colors.mutedForeground} />
        </Pressable>

        <View style={styles.documentsHeading}>
          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Documents</Text>
          <Text style={[styles.docTotal, { color: colors.mutedForeground }]}>{documents.length} attached</Text>
        </View>
        {documents.length ? documents.map((document) => (
          <DocumentRow key={`${document.kind}-${document.name}`} doc={document} colors={colors} tenantId={tenant.id}
            privacy={document.documentId ? privacyDocs.find((p) => p.id === document.documentId) : undefined}
            privacyState={privacyQuery.isPending ? "loading" : privacyQuery.isError ? "error" : "ready"} />
        )) : (
          <View style={[styles.noDocs, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Feather name="folder" size={18} color={colors.mutedForeground} />
            <Text style={[styles.noDocsText, { color: colors.mutedForeground }]}>No documents attached</Text>
          </View>
        )}

        {privacyQuery.isError ? (
          <View style={[styles.noDocs, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Feather name="alert-triangle" size={16} color={colors.destructive} />
            <Text style={[styles.noDocsText, { color: colors.foreground, flex: 1 }]}>{privacyErrorText(privacyQuery.error, "Consent status could not load.")} Cloud files stay closed until it loads.</Text>
            <Pressable onPress={() => privacyQuery.refetch()}><Text style={[styles.back, { color: colors.primary }]}>Retry</Text></Pressable>
          </View>
        ) : null}

        {cases.length ? <View style={{ gap: 8 }}>
          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Privacy reviews</Text>
          {cases.map((c) => <CaseLine key={c.id} c={c} colors={colors} />)}
        </View> : null}

        {tenantCase ? (
          <View style={[styles.noDocs, { backgroundColor: colors.secondary, borderColor: colors.border }]}>
            <Feather name="clock" size={16} color={colors.foreground} />
            <Text style={[styles.noDocsText, { color: colors.foreground, flex: 1 }]}>Deletion review {tenantCase.status === "requested" ? "requested" : tenantCase.status === "hold" ? "on hold" : "in progress"}. Records are retained until the review is decided.</Text>
          </View>
        ) : !confirmDelete ? (
          <Button label="Request deletion review" icon="trash-2" variant="danger" onPress={() => setConfirmDelete(true)} testID="request-tenant-deletion" />
        ) : (
          <View style={{ gap: 10 }}>
            <Text style={{ color: colors.foreground, fontSize: 12, lineHeight: 18 }}>This asks for the tenant record and its cloud documents to be reviewed for erasure. Nothing is erased now: records are retained pending review, and files on this device are not touched. Agreement expiry alone is not treated as move-out.</Text>
            <ErrorLine text={deleteError} />
            <Button label="Request review" icon="send" variant="danger" busy={deleteBusy} onPress={requestDeletionReview} testID="confirm-tenant-deletion" />
            <Button label="Keep as is" icon="x" variant="soft" disabled={deleteBusy} onPress={() => setConfirmDelete(false)} />
          </View>
        )}
        <Text style={[styles.privacy, { color: colors.mutedForeground }]}>Tenant details sync with your account. Cloud documents open via short-lived secure links only while consent is in place. Local only files remain on this device.</Text>
      </ScrollView>
    </>
  );
}

function InfoRow({ label, value, colors }: { label: string; value: string; colors: ReturnType<typeof useColors> }) {
  return <View style={styles.infoRow}><Text style={[styles.infoLabel, { color: colors.mutedForeground }]}>{label}</Text><Text style={[styles.infoValue, { color: colors.foreground }]}>{value}</Text></View>;
}

const statusCopy: Record<PrivacyDocument["consentStatus"], string> = { granted: "Consent recorded", withdrawn: "Withdrawn · access restricted", unrecorded: "Consent not recorded" };
const fmtDate = (d?: string | null) => d ? new Date(d).toLocaleDateString("en-IN", { dateStyle: "medium" }) : "";

function CaseLine({ c, colors }: { c: TenantPrivacyCase; colors: ReturnType<typeof useColors> }) {
  const label = c.status === "requested" ? "Review requested" : c.status === "hold" ? "On hold" : c.status === "processing" ? "Being processed" : "Review completed";
  return (
    <View style={[styles.docRow, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={[styles.docIcon, { backgroundColor: colors.secondary }]}><Feather name={c.status === "completed" ? "check" : "clock"} size={15} color={colors.foreground} /></View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.docKind, { color: colors.foreground }]}>{label} · {c.scope === "tenant" ? "Tenant record" : "Document"}</Text>
        <Text style={[styles.docName, { color: colors.mutedForeground }]}>Requested {fmtDate(c.requestedAt)}{c.reviewAt ? ` · next review ${fmtDate(c.reviewAt)}` : ""}</Text>
      </View>
    </View>
  );
}

function DocumentRow({ doc, colors, privacy, privacyState, tenantId }: {
  doc: TenantDocument;
  colors: ReturnType<typeof useColors>;
  privacy?: PrivacyDocument;
  privacyState: "loading" | "error" | "ready";
  tenantId: string;
}) {
  const queryClient = useQueryClient();
  const attest = useAttestDocumentConsent();
  const withdraw = useWithdrawDocumentConsent();
  const [mode, setMode] = useState<"idle" | "attest" | "withdraw">("idle");
  const [draft, setDraft] = useState<ConsentDraft>(emptyConsentDraft());
  const [error, setError] = useState("");
  const isCloud = Boolean(doc.documentId);
  const restricted = isCloud && (privacyState !== "ready" || !privacy || privacy.consentStatus === "withdrawn");

  const refresh = () => Promise.all([
    queryClient.invalidateQueries({ queryKey: getGetTenantPrivacyQueryKey(tenantId) }),
    queryClient.invalidateQueries({ queryKey: getListTenantPrivacyCasesQueryKey() }),
    queryClient.invalidateQueries({ queryKey: getListTenantsQueryKey() }),
  ]);

  const openDocument = async () => {
    if (doc.documentId) {
      // Cloud documents never fall back to a device copy: the privacy state decides access.
      if (privacyState === "loading") return Alert.alert("Checking access", "Consent status is still loading.");
      if (restricted) return Alert.alert("Access restricted", privacy?.consentStatus === "withdrawn" ? "Consent was withdrawn, so this file is restricted while it is reviewed." : "Consent status could not be confirmed. Try again shortly.");
      try {
        await openCloudDocument(doc.documentId);
      } catch (e) {
        Alert.alert("Could not open file", privacyErrorText(e, "The secure link could not be created. Try again."));
      }
      return;
    }
    if (!doc.uri) {
      Alert.alert("File not on this device", "Only the document name is synced to your account. Attach the file on this device to open it.");
      return;
    }
    try {
      await Linking.openURL(doc.uri);
    } catch {
      Alert.alert("File unavailable", "This file may have been cleared from temporary storage.");
    }
  };

  const submitAttest = async () => {
    if (!doc.documentId) return;
    const consent = toConsentInput(draft);
    if (typeof consent === "string") return setError(consent);
    setError("");
    try {
      await attest.mutateAsync({ id: doc.documentId, data: consent });
      await refresh();
      setMode("idle");
      setDraft(emptyConsentDraft());
    } catch (e) { setError(privacyErrorText(e, "Could not record consent evidence.")); }
  };

  const submitWithdraw = async () => {
    if (!doc.documentId) return;
    setError("");
    try {
      await withdraw.mutateAsync({ id: doc.documentId });
      await refresh();
      setMode("idle");
    } catch (e) { setError(privacyErrorText(e, "Could not record withdrawal.")); }
  };

  const sub = !isCloud ? "Local only" : privacyState === "loading" ? "Checking consent" : privacy ? statusCopy[privacy.consentStatus] : "Consent status unavailable";
  const tint = privacy?.consentStatus === "withdrawn" ? colors.destructive : privacy?.consentStatus === "unrecorded" || privacy?.reviewDue ? "#B07A2A" : colors.mutedForeground;

  return (
    <View style={{ gap: 8 }}>
      <Pressable onPress={openDocument} style={[styles.docRow, { backgroundColor: colors.card, borderColor: colors.border, opacity: restricted && privacyState === "ready" ? 0.7 : 1 }]}>
        <View style={[styles.docIcon, { backgroundColor: colors.secondary }]}><Feather name={restricted ? "lock" : "file-text"} size={16} color={colors.foreground} /></View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.docKind, { color: colors.foreground }]}>{doc.kind}</Text>
          <Text style={[styles.docName, { color: colors.mutedForeground }]} numberOfLines={1}>{doc.name}</Text>
          <Text style={[styles.docName, { color: tint, fontWeight: "600" }]} numberOfLines={2}>
            {sub}{privacy?.method ? ` · ${methodLabel(privacy.method)}` : ""}{privacy?.recordedAt ? ` · ${fmtDate(privacy.recordedAt)}` : ""}{privacy?.validUntil ? ` · until ${privacy.validUntil}` : ""}{privacy?.reviewDue ? " · review due" : ""}
          </Text>
        </View>
        <Feather name={!isCloud ? (doc.uri ? "external-link" : "alert-circle") : restricted ? "lock" : "cloud"} size={15} color={colors.mutedForeground} />
      </Pressable>
      {privacy && mode === "idle" ? (
        <View style={{ flexDirection: "row", gap: 8 }}>
          {privacy.consentStatus === "unrecorded" ? <Pressable testID={`attest-${privacy.id}`} onPress={() => setMode("attest")} style={[styles.chipBtn, { backgroundColor: colors.accent }]}><Text style={[styles.chipText, { color: colors.primary }]}>Record consent evidence</Text></Pressable> : null}
          {privacy.consentStatus !== "withdrawn" ? <Pressable testID={`withdraw-${privacy.id}`} onPress={() => setMode("withdraw")} style={[styles.chipBtn, { backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 }]}><Text style={[styles.chipText, { color: colors.destructive }]}>Tenant withdrew consent</Text></Pressable> : null}
        </View>
      ) : null}
      {mode === "attest" ? <>
        <ConsentPanel kind={doc.kind} draft={draft} onChange={setDraft} testPrefix={`attest-${privacy?.id}`} />
        <ErrorLine text={error} />
        <Button label="Save consent evidence" icon="check" busy={attest.isPending} onPress={submitAttest} disabled={typeof toConsentInput(draft) === "string"} />
        <Button label="Cancel" variant="soft" onPress={() => { setMode("idle"); setError(""); setDraft(emptyConsentDraft()); }} disabled={attest.isPending} />
      </> : null}
      {mode === "withdraw" ? <View style={{ gap: 8 }}>
        <Text style={{ color: colors.foreground, fontSize: 12, lineHeight: 18 }}>Recording a withdrawal restricts access to this {doc.kind} and asks for it to be reviewed. It is not erased instantly, and this does not settle whether another lawful basis applies.</Text>
        <ErrorLine text={error} />
        <Button label="Record withdrawal" icon="slash" variant="danger" busy={withdraw.isPending} onPress={submitWithdraw} />
        <Button label="Cancel" variant="soft" onPress={() => { setMode("idle"); setError(""); }} disabled={withdraw.isPending} />
      </View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingBottom: 45, gap: 15 },
  notFound: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  notFoundText: { fontSize: 17, fontWeight: "700" },
  back: { fontSize: 13, fontWeight: "700" },
  hero: { borderRadius: 20, padding: 19 },
  heroTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  avatar: { width: 53, height: 53, borderRadius: 18, backgroundColor: "#315452", alignItems: "center", justifyContent: "center" },
  initial: { color: "#E8B99E", fontSize: 23, fontWeight: "700" },
  editButton: { minHeight: 36, paddingHorizontal: 11, borderRadius: 11, backgroundColor: "#315452", flexDirection: "row", alignItems: "center", gap: 7 },
  editText: { color: "#fff", fontSize: 12, fontWeight: "600" },
  heroName: { color: "#fff", fontSize: 23, fontWeight: "700", marginTop: 14 },
  heroPhone: { color: "#D0DAD6", fontSize: 13, marginTop: 4 },
  moneyRow: { flexDirection: "row", gap: 11 },
  moneyCard: { flex: 1, borderWidth: 1, borderRadius: 17, padding: 14, minHeight: 91, justifyContent: "space-between" },
  moneyLabel: { fontSize: 9, letterSpacing: 0.8, fontWeight: "700" },
  moneyValue: { fontSize: 20, fontWeight: "700" },
  detailsCard: { borderWidth: 1, borderRadius: 18, padding: 16 },
  sectionTitle: { fontSize: 16, fontWeight: "700" },
  infoRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 14 },
  infoLabel: { fontSize: 12 },
  infoValue: { fontSize: 12, fontWeight: "600" },
  divider: { height: 1 },
  documentsHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 2 },
  docTotal: { fontSize: 12 },
  noDocs: { borderWidth: 1, borderRadius: 15, minHeight: 54, flexDirection: "row", alignItems: "center", paddingHorizontal: 14, gap: 10 },
  noDocsText: { fontSize: 12 },
  docRow: { borderWidth: 1, borderRadius: 15, minHeight: 58, padding: 10, flexDirection: "row", alignItems: "center", gap: 10 },
  docIcon: { width: 35, height: 35, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  docKind: { fontSize: 12, fontWeight: "700" },
  docName: { fontSize: 10, marginTop: 3 },
  deleteButton: { minHeight: 47, borderWidth: 1, borderRadius: 14, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 5 },
  deleteText: { color: "#B94235", fontSize: 13, fontWeight: "700" },
  chipBtn: { minHeight: 34, borderRadius: 11, paddingHorizontal: 11, justifyContent: "center" },
  chipText: { fontSize: 11, fontWeight: "700" },
  privacy: { fontSize: 10, lineHeight: 15, textAlign: "center" },
});
