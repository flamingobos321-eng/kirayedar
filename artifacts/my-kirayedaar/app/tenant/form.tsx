import { Feather } from "@expo/vector-icons";
import * as DocumentPicker from "expo-document-picker";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { getGetManagementQueryKey, getGetTenantPrivacyQueryKey, getListTenantPrivacyCasesQueryKey, getListTenantsQueryKey, withdrawDocumentConsent, useCreateTenant, useGetManagement, useListTenants, useUpdateTenant } from "@workspace/api-client-react";
import { pickWebDocument, privacyErrorText, uploadDocumentFile, validateDocument } from "@/lib/cloudDocuments";
import { ConsentDraft, ConsentPanel, emptyConsentDraft, toConsentInput } from "@/components/manage/ConsentEvidence";
import { KeyboardAwareScrollViewCompat } from "@/components/KeyboardAwareScrollViewCompat";
import { useColors } from "@/hooks/useColors";
import {
  DocumentKind,
  LocalTenantDocument,
  TenantDocument,
  useTenantDocuments,
} from "@/state/tenants";

const documentKinds: DocumentKind[] = [
  "Agreement copy",
  "PAN card",
  "Aadhaar card",
  "Driving licence",
  "College / School ID",
];

function getErrorMessage(error: unknown) {
  if (error && typeof error === "object" && "message" in error) {
    return String((error as { message: unknown }).message);
  }
  return "Could not save this tenant. Check your connection and try again.";
}

export default function TenantFormScreen() {
  const colors = useColors();
  const router = useRouter();
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{ id?: string }>();
  const tenantsQuery = useListTenants();
  const createMutation = useCreateTenant();
  const updateMutation = useUpdateTenant();
  const { documentsByTenant, ready: documentsReady, saveTenantDocuments } = useTenantDocuments();
  const existing = useMemo(
    () => tenantsQuery.data?.tenants.find((tenant) => tenant.id === params.id),
    [tenantsQuery.data?.tenants, params.id],
  );

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [moveInDate, setMoveInDate] = useState("");
  const [moveOutDate, setMoveOutDate] = useState("");
  const [agreementDate, setAgreementDate] = useState("");
  const [rent, setRent] = useState("");
  const [deposit, setDeposit] = useState("");
  const [documents, setDocuments] = useState<TenantDocument[]>([]);
  const [propertyId, setPropertyId] = useState<string>("");
  const [leaseEndDate, setLeaseEndDate] = useState("");
  const [rentDueDay, setRentDueDay] = useState("");
  const pendingAssets = useRef<Partial<Record<DocumentKind, DocumentPicker.DocumentPickerAsset>>>({});
  const managementQuery = useGetManagement();
  const canCloud = Boolean(managementQuery.data?.canDocuments);
  const properties = (managementQuery.data?.records ?? []).filter((record) => record.kind === "properties");
  const [consents, setConsents] = useState<Partial<Record<DocumentKind, ConsentDraft>>>({});
  const [consentFor, setConsentFor] = useState<DocumentKind | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!existing) return;
    setName(existing.name);
    setPhone(existing.phone);
    setMoveInDate(existing.moveInDate);
    setMoveOutDate(existing.moveOutDate ?? "");
    setAgreementDate(existing.agreementDate);
    setRent(String(existing.rent));
    setDeposit(String(existing.deposit));
    setPropertyId(existing.propertyId ?? "");
    setLeaseEndDate(existing.leaseEndDate ?? "");
    setRentDueDay(existing.rentDueDay ? String(existing.rentDueDay) : "");
    const localDocuments = documentsByTenant[existing.id] ?? [];
    setDocuments(
      existing.documents.map((document) => ({
        ...document,
        uri: localDocuments.find((item) => item.kind === document.kind)?.uri,
      })),
    );
  }, [documentsByTenant, existing]);

  const pickDocument = async (kind: DocumentKind) => {
    if (!canCloud) {
      Alert.alert("Basic or higher required", "New documents need private cloud storage, which starts with Basic. Existing local references remain accessible.");
      return;
    }
    const consent = toConsentInput(consents[kind]);
    if (typeof consent === "string") {
      Alert.alert("Consent evidence needed", consent);
      return;
    }
    try {
      const webAsset = Platform.OS === "web" ? await pickWebDocument() : undefined;
      const result = Platform.OS === "web" ? { canceled: !webAsset, assets: webAsset ? [webAsset] : [] } : await DocumentPicker.getDocumentAsync({
        type: ["application/pdf", "image/*"],
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (!result.canceled && result.assets[0]) {
        const file = result.assets[0];
        const checked = validateDocument(file);
        if (canCloud && typeof checked === "string") {
          Alert.alert("File not supported", checked);
          return;
        }
        pendingAssets.current[kind] = file;
        setDocuments((current) => [
          ...current.filter((document) => document.kind !== kind),
          { kind, name: file.name, uri: file.uri },
        ]);
        setConsentFor(null);
      }
    } catch {
      Alert.alert("Could not open files", "Please try again.");
    }
  };

  const [withdrawn, setWithdrawn] = useState<Record<string, boolean>>({});
  const [withdrawing, setWithdrawing] = useState<DocumentKind | null>(null);

  // Saved cloud documents cannot be detached: report a withdrawal and keep the reference for owner review.
  const withdrawCloudDocument = (kind: DocumentKind, documentId: string) => {
    Alert.alert(
      "Report consent withdrawal?",
      "The cloud copy is not removed from this record. Access is restricted and the document is sent for owner review. It is not erased instantly.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Report withdrawal", style: "destructive", onPress: async () => {
          setWithdrawing(kind);
          setError("");
          try {
            await withdrawDocumentConsent(documentId);
            setWithdrawn((current) => ({ ...current, [documentId]: true }));
            await Promise.all([
              existing ? queryClient.invalidateQueries({ queryKey: getGetTenantPrivacyQueryKey(existing.id) }) : Promise.resolve(),
              queryClient.invalidateQueries({ queryKey: getListTenantPrivacyCasesQueryKey() }),
            ]);
          } catch (e) {
            setError(`${kind}: ${privacyErrorText(e, "Could not report withdrawal.")}`);
          } finally {
            setWithdrawing(null);
          }
        } },
      ],
    );
  };

  const removeDocument = (kind: DocumentKind) => {
    const current = documents.find((document) => document.kind === kind);
    if (current?.documentId && !pendingAssets.current[kind]) {
      if (!withdrawn[current.documentId]) withdrawCloudDocument(kind, current.documentId);
      return;
    }
    delete pendingAssets.current[kind];
    setConsents((current) => { const next = { ...current }; delete next[kind]; return next; });
    if (consentFor === kind) setConsentFor(null);
    setDocuments((current) => current.filter((document) => document.kind !== kind));
  };

  const save = async () => {
    const cleanName = name.trim();
    const monthlyRent = Number(rent.replace(/,/g, ""));
    const securityDeposit = Number(deposit.replace(/,/g, "")) || 0;
    if (!cleanName) return setError("Add the tenant’s name to continue.");
    if (!Number.isInteger(monthlyRent) || monthlyRent <= 0) {
      return setError("Enter a valid monthly rent in whole rupees.");
    }
    if (!Number.isInteger(securityDeposit) || securityDeposit < 0) {
      return setError("Enter a valid deposit in whole rupees.");
    }
    if (!documentsReady) {
      return setError("Your local document list is still loading. Try again shortly.");
    }

    const dueDay = rentDueDay.trim() ? Number(rentDueDay) : undefined;
    if (dueDay !== undefined && (!Number.isInteger(dueDay) || dueDay < 1 || dueDay > 28)) {
      return setError("Rent due day must be a whole number from 1 to 28.");
    }
    if (leaseEndDate.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(leaseEndDate.trim())) {
      return setError("Lease end date must be YYYY-MM-DD.");
    }

    setBusy(true);
    setError("");
    const uploadedDocuments: TenantDocument[] = [];
    for (const document of documents) {
      const asset = pendingAssets.current[document.kind];
      if (!asset) { uploadedDocuments.push(document); continue; }
      if (!canCloud) {
        setBusy(false);
        return setError(`${document.kind} cannot be uploaded on your current package. Remove it to continue.`);
      }
      const consent = toConsentInput(consents[document.kind]);
      if (typeof consent === "string") {
        setBusy(false);
        setConsentFor(document.kind);
        return setError(`${document.kind}: ${consent}`);
      }
      try {
        const documentId = await uploadDocumentFile(asset, document.kind, consent);
        // Keep each success so a retry only re-sends what failed; evidence for failed files stays pending.
        delete pendingAssets.current[document.kind];
        uploadedDocuments.push({ ...document, documentId });
        setDocuments((current) => current.map((item) => item.kind === document.kind ? { ...item, documentId } : item));
      } catch (uploadError) {
        setBusy(false);
        return setError(`${document.kind} upload failed: ${privacyErrorText(uploadError, "Check your connection.")} Tenant details were not saved; your consent evidence is kept for retry.`);
      }
    }
    const payload = {
      name: cleanName,
      phone: phone.trim(),
      moveInDate: moveInDate.trim(),
      moveOutDate: moveOutDate.trim(),
      agreementDate: agreementDate.trim(),
      rent: monthlyRent,
      deposit: securityDeposit,
      propertyId: propertyId || null,
      leaseEndDate: leaseEndDate.trim(),
      rentDueDay: dueDay,
      documents: uploadedDocuments.map(({ kind, name: documentName, documentId }) => ({
        kind,
        name: documentName,
        ...(documentId ? { documentId } : {}),
      })),
    };

    try {
      const saved = existing
        ? await updateMutation.mutateAsync({ id: existing.id, data: payload })
        : await createMutation.mutateAsync({ data: payload });
      const localFiles = uploadedDocuments.filter(
        (document): document is LocalTenantDocument => Boolean(document.uri),
      );
      saveTenantDocuments(saved.id, localFiles);
      setConsents({});
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: getListTenantsQueryKey() }),
        queryClient.invalidateQueries({ queryKey: getGetManagementQueryKey() }),
        queryClient.invalidateQueries(),
      ]);
      router.replace({ pathname: "/tenant/[id]", params: { id: saved.id } });
    } catch (saveError) {
      const message = getErrorMessage(saveError);
      setError(message);
      if (message.toLowerCase().includes("limit")) {
        Alert.alert("Package limit reached", message, [
          { text: "Not now", style: "cancel" },
          { text: "View packages", onPress: () => router.push("/(tabs)/plans") },
        ]);
      }
    } finally {
      setBusy(false);
    }
  };

  if (params.id && tenantsQuery.isPending) {
    return <View style={[styles.loading, { backgroundColor: colors.background }]}><ActivityIndicator color={colors.primary} /></View>;
  }
  if (params.id && (tenantsQuery.isError || !existing)) {
    return <View style={[styles.loading, { backgroundColor: colors.background, padding: 24 }]}><Text style={{ color: colors.foreground, textAlign: "center" }}>Tenant record not found or unavailable.</Text></View>;
  }

  return (
    <>
      <Stack.Screen options={{ title: existing ? "Edit tenant" : "New tenant", headerBackTitle: "Back" }} />
      <KeyboardAwareScrollViewCompat
        style={{ flex: 1, backgroundColor: colors.background }}
        contentContainerStyle={styles.page}
        bottomOffset={72}
        keyboardShouldPersistTaps="handled"
      >
        <View style={[styles.introCard, { backgroundColor: colors.foreground }]}>
          <Text style={styles.introEyebrow}>TENANT DETAILS</Text>
          <Text style={styles.introTitle}>{existing ? "Keep details up to date." : "A place for the important details."}</Text>
          <Text style={styles.introCopy}>Add rental dates, payment details and document references.</Text>
        </View>
        <View style={styles.group}>
          <Text style={[styles.section, { color: colors.foreground }]}>About the tenant</Text>
          <Field label="Full name *" value={name} onChangeText={setName} placeholder="e.g. Asha Sharma" colors={colors} />
          <Field label="Phone number" value={phone} onChangeText={setPhone} placeholder="+91 98765 43210" keyboardType="phone-pad" colors={colors} />
        </View>
        <View style={styles.group}>
          <Text style={[styles.section, { color: colors.foreground }]}>Rental details</Text>
          <Field label="Monthly rent *" value={rent} onChangeText={setRent} placeholder="₹ 15,000" keyboardType="decimal-pad" colors={colors} />
          <Field label="Deposit collected" value={deposit} onChangeText={setDeposit} placeholder="₹ 30,000" keyboardType="decimal-pad" colors={colors} />
          <View style={styles.twoColumns}>
            <View style={{ flex: 1 }}><Field label="Move-in date" value={moveInDate} onChangeText={setMoveInDate} placeholder="YYYY-MM-DD" colors={colors} /></View>
            <View style={{ flex: 1 }}><Field label="Agreement date" value={agreementDate} onChangeText={setAgreementDate} placeholder="YYYY-MM-DD" colors={colors} /></View>
          </View>
          <Text style={[styles.dateHint, { color: colors.mutedForeground }]}>Use DD/MM/YYYY</Text>
          <View style={styles.twoColumns}>
            <View style={{ flex: 1 }}><Field label="Rent due day (1-28)" value={rentDueDay} onChangeText={setRentDueDay} placeholder="5" keyboardType="decimal-pad" colors={colors} /></View>
            <View style={{ flex: 1 }}><Field label="Lease ends" value={leaseEndDate} onChangeText={setLeaseEndDate} placeholder="YYYY-MM-DD" keyboardType="decimal-pad" colors={colors} /></View>
          </View>
          <Text style={[styles.label, { color: colors.foreground }]}>Property</Text>
          <Field label="Confirmed move-out date (leave blank if active)" value={moveOutDate} onChangeText={setMoveOutDate} placeholder="YYYY-MM-DD" colors={colors} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7 }} keyboardShouldPersistTaps="handled">
            {[{ id: "", name: "None" }, ...properties].map((property) => {
              const active = property.id === propertyId;
              return (
                <Pressable key={property.id || "none"} onPress={() => setPropertyId(property.id)} style={[styles.chip, { backgroundColor: active ? colors.foreground : colors.card, borderColor: active ? colors.foreground : colors.border }]}>
                  <Text style={{ color: active ? colors.background : colors.foreground, fontSize: 12, fontWeight: "600" }}>{property.name}</Text>
                </Pressable>
              );
            })}
            <Pressable onPress={() => router.push("/manage/properties")} style={[styles.chip, { backgroundColor: colors.accent, borderColor: colors.accent }]}>
              <Text style={{ color: colors.primary, fontSize: 12, fontWeight: "700" }}>Manage</Text>
            </Pressable>
          </ScrollView>
        </View>
        <View style={styles.group}>
          <Text style={[styles.section, { color: colors.foreground }]}>Documents</Text>
          <Text style={[styles.docHint, { color: colors.mutedForeground }]}>{canCloud ? "PDF, JPEG, PNG or WebP up to 10 MB. Each new file needs its own consent evidence before you choose it, and uploads privately when you save." : "Adding new KYC files needs Basic or higher. Existing local references stay listed; files on your device are not touched."}</Text>
          {documentKinds.map((kind) => {
            const attached = documents.find((document) => document.kind === kind);
            const open = consentFor === kind && !attached;
            const draft = consents[kind] ?? emptyConsentDraft();
            const ready = typeof toConsentInput(consents[kind]) !== "string";
            return (
              <View key={kind} style={{ gap: 8 }}>
              <View style={[styles.docRow, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <View style={[styles.docIcon, { backgroundColor: attached ? "#E8F0EB" : colors.secondary }]}><Feather name={attached ? "check" : "file-text"} size={17} color={attached ? "#39715F" : colors.foreground} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.docTitle, { color: colors.foreground }]}>{kind}</Text>
                  <Text numberOfLines={1} style={[styles.docName, { color: colors.mutedForeground }]}>{attached ? `${attached.name} · ${attached.documentId ? (withdrawn[attached.documentId] ? "Withdrawal reported · pending owner review" : "Cloud") : pendingAssets.current[kind] && canCloud ? "Consent recorded · uploads on save" : "Local only"}` : "No file attached"}</Text>
                </View>
                {attached ? (
                  attached.documentId && !pendingAssets.current[kind] ? (
                    withdrawn[attached.documentId] ? <Feather name="lock" size={16} color={colors.mutedForeground} style={{ padding: 10 }} /> :
                    <Pressable accessibilityLabel={`Report consent withdrawal for ${kind}`} disabled={withdrawing === kind} onPress={() => removeDocument(kind)} style={[styles.attachButton, { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border }]}>{withdrawing === kind ? <ActivityIndicator color={colors.primary} /> : <Text style={[styles.attachText, { color: colors.destructive }]}>Withdraw</Text>}</Pressable>
                  ) : (
                    <Pressable accessibilityLabel={`Remove ${kind}`} onPress={() => removeDocument(kind)} style={styles.docAction}><Feather name="x" size={18} color={colors.mutedForeground} /></Pressable>
                  )
                ) : (
                  <Pressable accessibilityLabel={`Attach ${kind}`} disabled={!canCloud} onPress={() => setConsentFor(consentFor === kind ? null : kind)} style={[styles.attachButton, { backgroundColor: colors.accent, opacity: canCloud ? 1 : 0.4 }]}><Text style={[styles.attachText, { color: colors.primary }]}>Add</Text></Pressable>
                )}
              </View>
              {open ? (
                <>
                  <ConsentPanel kind={kind} draft={draft} onChange={(next) => setConsents((current) => ({ ...current, [kind]: next }))} testPrefix={`consent-${kind.replace(/[^A-Za-z]+/g, "-").toLowerCase()}`} />
                  <View style={styles.twoColumns}>
                    <Pressable onPress={() => setConsentFor(null)} style={[styles.panelButton, { borderColor: colors.border, backgroundColor: colors.card }]}><Text style={[styles.attachText, { color: colors.foreground }]}>Cancel</Text></Pressable>
                    <Pressable testID={`choose-file-${kind}`} disabled={!ready} onPress={() => pickDocument(kind)} style={[styles.panelButton, { flex: 2, borderColor: colors.primary, backgroundColor: colors.primary, opacity: ready ? 1 : 0.4 }]}><Text style={[styles.attachText, { color: colors.primaryForeground }]}>Choose file</Text></Pressable>
                  </View>
                </>
              ) : null}
              </View>
            );
          })}
        </View>
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        <Pressable testID="save-tenant" onPress={save} disabled={busy} style={[styles.saveButton, { backgroundColor: colors.primary, opacity: busy ? 0.7 : 1 }]}>
          {busy ? <ActivityIndicator color="#fff" /> : <><Text style={styles.saveText}>{existing ? "Save changes" : "Save tenant"}</Text><Feather name="arrow-right" size={17} color="#fff" /></>}
        </Pressable>
        <Text style={[styles.securityNote, { color: colors.mutedForeground }]}>{canCloud ? "Cloud files are private and opened through short-lived links. Files marked Local only stay on this device." : "Files marked Local only stay on this device and are not backed up."}</Text>
      </KeyboardAwareScrollViewCompat>
    </>
  );
}

function Field({ label, value, onChangeText, placeholder, keyboardType, colors }: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  keyboardType?: "default" | "phone-pad" | "decimal-pad";
  colors: ReturnType<typeof useColors>;
}) {
  return (
    <View style={styles.fieldWrap}>
      <Text style={[styles.label, { color: colors.foreground }]}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.mutedForeground}
        keyboardType={keyboardType}
        style={[styles.input, { backgroundColor: colors.card, borderColor: colors.border, color: colors.foreground }]}
        autoCapitalize={keyboardType === "phone-pad" || keyboardType === "decimal-pad" ? "none" : "words"}
        testID={`field-${label.toLowerCase().replace(/[^a-z]+/g, "-")}`}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingBottom: 38, gap: 21 },
  loading: { flex: 1, alignItems: "center", justifyContent: "center" },
  introCard: { borderRadius: 19, padding: 18 },
  introEyebrow: { color: "#D8A78F", fontSize: 10, fontWeight: "700", letterSpacing: 1.2 },
  introTitle: { color: "#FFFFFF", fontSize: 21, fontWeight: "700", lineHeight: 27, marginTop: 8 },
  introCopy: { color: "#D0DAD6", fontSize: 12, lineHeight: 18, marginTop: 6 },
  group: { gap: 12 },
  section: { fontSize: 17, fontWeight: "700", marginBottom: 1 },
  fieldWrap: { gap: 6 },
  label: { fontSize: 12, fontWeight: "600" },
  input: { height: 48, borderRadius: 13, borderWidth: 1, paddingHorizontal: 13, fontSize: 14 },
  twoColumns: { flexDirection: "row", gap: 11 },
  chip: { borderWidth: 1, borderRadius: 20, paddingHorizontal: 13, height: 36, justifyContent: "center" },
  dateHint: { fontSize: 10, marginTop: -8 },
  docHint: { fontSize: 12, lineHeight: 17, marginTop: -6 },
  docRow: { borderWidth: 1, borderRadius: 15, padding: 11, flexDirection: "row", alignItems: "center", gap: 10 },
  docIcon: { width: 35, height: 35, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  docTitle: { fontSize: 12, fontWeight: "700" },
  docName: { fontSize: 10, marginTop: 3 },
  docAction: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  attachButton: { minWidth: 48, height: 34, borderRadius: 11, paddingHorizontal: 10, alignItems: "center", justifyContent: "center" },
  panelButton: { flex: 1, height: 40, borderRadius: 12, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  attachText: { fontSize: 12, fontWeight: "700" },
  error: { color: "#B94235", fontSize: 12, fontWeight: "600" },
  saveButton: { height: 51, borderRadius: 15, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 9 },
  saveText: { color: "#fff", fontSize: 14, fontWeight: "700" },
  securityNote: { textAlign: "center", fontSize: 10, lineHeight: 15, marginTop: -12 },
});
