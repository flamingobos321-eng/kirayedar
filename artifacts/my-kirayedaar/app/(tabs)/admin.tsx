import { Feather } from "@expo/vector-icons";
import { useAuth } from "@clerk/expo";
import {
  getListClientsQueryKey,
  getListPlansQueryKey,
  useGetAccountProfile,
  useListClients,
  useListPlans,
  useUpdateClientPackage,
  useUpdatePlan,
  useListSupportRequests,
  useUpdateSupportRequest,
  getListSupportRequestsQueryKey,
} from "@workspace/api-client-react";
import type { ClientAccount, Plan, PlanId } from "@workspace/api-client-react";
import { useRouter } from "expo-router";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { useColors } from "@/hooks/useColors";

type PlanDraft = { name: string; maxTenants: string; monthlyPriceRupees: string; active: boolean };

function errorText(error: unknown) {
  return error instanceof Error ? error.message : "Please try again.";
}

export default function AdminScreen() {
  const colors = useColors();
  const { signOut } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  const profileQuery = useGetAccountProfile();
  const clientsQuery = useListClients();
  const plansQuery = useListPlans();
  const updateClient = useUpdateClientPackage();
  const updatePlan = useUpdatePlan();
  const supportQuery = useListSupportRequests();
  const updateSupport = useUpdateSupportRequest();
  const [allowances, setAllowances] = useState<Record<string, string>>({});
  const [drafts, setDrafts] = useState<Record<string, PlanDraft>>({});
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState("");

  useEffect(() => {
    if (!plansQuery.data) return;
    setDrafts(Object.fromEntries(
      plansQuery.data.plans.map((plan) => [plan.id, {
        name: plan.name,
        maxTenants: String(plan.maxTenants),
        monthlyPriceRupees: String(plan.monthlyPriceRupees),
        active: plan.active,
      }]),
    ));
  }, [plansQuery.data]);

  if (profileQuery.isPending || plansQuery.isPending || clientsQuery.isPending) {
    return <View style={[styles.loading, { backgroundColor: colors.background }]}><ActivityIndicator color={colors.primary} /></View>;
  }

  if (profileQuery.data?.role !== "owner") {
    return <View style={[styles.loading, { backgroundColor: colors.background, padding: 24 }]}><Text style={{ color: colors.foreground, textAlign: "center" }}>Owner access is required for this page.</Text></View>;
  }

  if (plansQuery.isError || clientsQuery.isError) {
    return <View style={[styles.loading, { backgroundColor: colors.background, padding: 24 }]}><Text style={{ color: colors.foreground, textAlign: "center" }}>Could not load owner controls. Check your connection and try again.</Text></View>;
  }

  const plans = plansQuery.data?.plans ?? [];
  const clients = clientsQuery.data?.clients ?? [];

  const updateClientValue = async (
    client: ClientAccount,
    next: { planId: PlanId; subscriptionStatus: "active" | "paused"; tenantAllowance?: number },
  ) => {
    try {
      await updateClient.mutateAsync({ id: client.id, data: next });
      await queryClient.invalidateQueries({ queryKey: getListClientsQueryKey() });
    } catch (error) {
      Alert.alert("Could not update client", errorText(error));
    }
  };

  const savePlan = async (plan: Plan) => {
    const draft = drafts[plan.id];
    const maxTenants = Number(draft?.maxTenants);
    const monthlyPriceRupees = Number(draft?.monthlyPriceRupees);
    if (!draft?.name.trim() || !Number.isInteger(maxTenants) || maxTenants < 1 || !Number.isInteger(monthlyPriceRupees) || monthlyPriceRupees < 0) {
      Alert.alert("Check package details", "Enter a package name, a whole-number tenant limit, and a non-negative whole-number price.");
      return;
    }
    try {
      await updatePlan.mutateAsync({
        id: plan.id,
        data: { name: draft.name.trim(), maxTenants, monthlyPriceRupees, active: draft.active },
      });
      await queryClient.invalidateQueries({ queryKey: getListPlansQueryKey() });
      Alert.alert("Package saved", "The updated package details are now available in the app.");
    } catch (error) {
      Alert.alert("Could not save package", errorText(error));
    }
  };

  const patchDraft = (planId: string, patch: Partial<PlanDraft>) => {
    setDrafts((current) => ({ ...current, [planId]: { ...current[planId], ...patch } }));
  };

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.page}>
      <Pressable accessibilityRole="button" accessibilityLabel="Sign out" testID="owner-sign-out" disabled={signingOut}
        style={{ alignSelf: "flex-end", flexDirection: "row", alignItems: "center", gap: 7, padding: 10 }}
        onPress={async () => {
          setSigningOut(true); setSignOutError("");
          try { await signOut(); queryClient.clear(); }
          catch { setSignOutError("Could not sign out. Please retry."); }
          finally { setSigningOut(false); }
        }}>
        <Feather name="log-out" size={18} color={colors.primary} />
        <Text style={{ color: colors.primary }}>{signingOut ? "Signing out…" : "Sign out"}</Text>
      </Pressable>
      {signOutError ? <Text accessibilityRole="alert" style={{ color: colors.destructive }}>{signOutError}</Text> : null}
      <Text style={[styles.eyebrow, { color: colors.mutedForeground }]}>APP OWNER</Text>
      <Text style={[styles.heading, { color: colors.foreground }]}>Client & package management</Text>
      <Text style={[styles.intro, { color: colors.mutedForeground }]}>Assign packages and pause client accounts. Changes are enforced by the server.</Text>

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {([["deletion-admin", "clipboard", "Deletion review", "/deletion-admin"], ["tenant-privacy-admin", "shield", "Tenant privacy", "/tenant-privacy-admin"], ["privacy", "shield", "Privacy", "/privacy"], ["account-deletion", "user-x", "My account deletion", "/account-deletion"]] as const).map(([id, icon, label, href]) => (
          <Pressable key={id} testID={`owner-link-${id}`} accessibilityRole="link" accessibilityLabel={label} onPress={() => router.push(href)}
            style={{ flexDirection: "row", alignItems: "center", gap: 7, paddingHorizontal: 13, minHeight: 40, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card }}>
            <Feather name={icon} size={15} color={colors.primary} />
            <Text style={{ color: colors.foreground, fontWeight: "600", fontSize: 12 }}>{label}</Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Clients</Text>
        <Text style={[styles.count, { color: colors.mutedForeground }]}>{clients.length} accounts</Text>
      </View>
      {clients.length ? clients.map((client) => (
        <View key={client.id} style={[styles.clientCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.clientTop}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.clientName, { color: colors.foreground }]}>{client.name || client.email}</Text>
              <Text style={[styles.clientEmail, { color: colors.mutedForeground }]}>{client.email}</Text>
              <Text style={[styles.clientUsage, { color: colors.mutedForeground }]}>{client.tenantCount} tenant{client.tenantCount === 1 ? "" : "s"}</Text>
              <Text style={[styles.clientUsage, { color: colors.mutedForeground }]}>{client.billingManaged ? `Billing: ${client.billingStatus?.replace("_", " ")}` : "Complimentary / no billed subscription"}</Text>
              {client.billingRenewsAt ? <Text style={[styles.clientUsage, { color: colors.mutedForeground }]}>Paid period ends {new Date(client.billingRenewsAt).toLocaleDateString("en-IN")}</Text> : null}
            </View>
            <View style={styles.status}>
              <Text style={[styles.statusText, { color: client.subscriptionStatus === "active" ? colors.primary : colors.mutedForeground }]}>{client.subscriptionStatus === "active" ? "Active" : "Paused"}</Text>
              <Switch
                value={client.subscriptionStatus === "active"}
                onValueChange={(active) => updateClientValue(client, { planId: client.planId, subscriptionStatus: active ? "active" : "paused" })}
                trackColor={{ false: colors.border, true: colors.primary }}
                thumbColor="#FFFFFF"
                accessibilityLabel={`Set ${client.name || client.email} account status`}
              />
            </View>
          </View>
          <Text style={[styles.packageLabel, { color: colors.mutedForeground }]}>PACKAGE</Text>
          <View style={styles.planButtons}>
            {plans.filter(plan => !plan.legacy || client.planId === plan.id).map((plan) => {
              const selected = client.planId === plan.id;
              const unavailable = !selected && (client.billingManaged || !plan.active || client.tenantCount > plan.maxTenants);
              return (
                <Pressable
                  key={plan.id}
                  disabled={selected || unavailable || updateClient.isPending}
                  onPress={() => updateClientValue(client, { planId: plan.id, subscriptionStatus: client.subscriptionStatus })}
                  style={[
                    styles.planChip,
                    { borderColor: selected ? colors.primary : colors.border, backgroundColor: selected ? colors.accent : colors.background },
                    unavailable && { opacity: 0.45 },
                  ]}
                >
                  <Text style={[styles.planChipText, { color: selected ? colors.primary : colors.foreground }]}>{plan.name}</Text>
                  <Text style={[styles.planChipMeta, { color: colors.mutedForeground }]}>
                    {plan.maxTenants} tenants · {plan.monthlyPriceRupees ? `₹${plan.monthlyPriceRupees}` : "Free"}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {!client.billingManaged ? (
            <View style={{ gap: 8, marginTop: 12 }}>
              <Text style={{ color: colors.mutedForeground }}>Basic tenant places (complimentary assignment only)</Text>
              <TextInput accessibilityLabel={`Basic tenant places for ${client.name}`} keyboardType="number-pad"
                value={allowances[client.id] ?? String(client.tenantAllowance ?? 1)}
                onChangeText={value => setAllowances(current => ({ ...current, [client.id]: value }))}
                style={{ color: colors.foreground, borderColor: colors.border, borderWidth: 1, borderRadius: 10, padding: 12 }} />
              <Pressable onPress={() => {
                const quantity = Number(allowances[client.id] ?? client.tenantAllowance ?? 1);
                if (!Number.isInteger(quantity) || quantity < Math.max(1, client.tenantCount) || quantity > 1000) {
                  Alert.alert("Check tenant places", "Enter a whole number from the client's current tenant count (at least 1) to 1000."); return;
                }
                void updateClientValue(client, { planId: "basic", subscriptionStatus: client.subscriptionStatus, tenantAllowance: quantity });
              }} disabled={updateClient.isPending} style={[styles.saveButton, { backgroundColor: colors.primary }]}>
                <Text style={styles.saveText}>Assign Basic places</Text>
              </Pressable>
            </View>
          ) : null}
          {client.billingManaged ? <Text style={[styles.clientUsage, { color: colors.mutedForeground }]}>The package follows verified billing. Account pause controls remain available; pausing does not stop billing.</Text> : null}
        </View>
      )) : (
        <View style={[styles.empty, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Feather name="users" size={20} color={colors.mutedForeground} />
          <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>New landlord accounts will appear here after their first sign-in.</Text>
        </View>
      )}

      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Packages</Text>
        <Text style={[styles.count, { color: colors.mutedForeground }]}>INR / month</Text>
      </View>
      {plans.filter(plan => !plan.legacy).map((plan) => {
        const draft = drafts[plan.id] ?? {
          name: plan.name,
          maxTenants: String(plan.maxTenants),
          monthlyPriceRupees: String(plan.monthlyPriceRupees),
          active: plan.active,
        };
        return (
          <View key={plan.id} style={[styles.packageCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.packageTop}>
              <Text style={[styles.packageId, { color: colors.mutedForeground }]}>{plan.id.toUpperCase()}</Text>
              <View style={styles.activeControl}>
                <Text style={[styles.activeLabel, { color: colors.mutedForeground }]}>{draft.active ? "Available" : "Hidden"}</Text>
                <Switch
                  value={draft.active}
                  onValueChange={(active) => patchDraft(plan.id, { active })}
                  trackColor={{ false: colors.border, true: colors.primary }}
                  thumbColor="#FFFFFF"
                  accessibilityLabel={`Toggle ${plan.name} package availability`}
                />
              </View>
            </View>
            <AdminField label="Package name" value={draft.name} onChangeText={(value) => patchDraft(plan.id, { name: value })} colors={colors} />
            <View style={styles.twoFields}>
              <AdminField label="Tenant limit · fixed" value={draft.maxTenants} onChangeText={() => {}} editable={false} colors={colors} />
              <AdminField label="Monthly price ₹ · fixed" value={draft.monthlyPriceRupees} onChangeText={() => {}} editable={false} colors={colors} />
            </View>
            <Pressable onPress={() => savePlan(plan)} disabled={updatePlan.isPending} style={[styles.saveButton, { backgroundColor: colors.primary, opacity: updatePlan.isPending ? 0.6 : 1 }]}>
              <Text style={styles.saveText}>Save package</Text>
            </Pressable>
          </View>
        );
      })}
      <Text style={[styles.notice, { color: colors.mutedForeground }]}>Basic is ₹10 per tenant monthly or ₹120 yearly before approved store-price adjustments. Plus is ₹99 monthly / ₹999 yearly for 10 tenants. Portfolio is ₹249 monthly / ₹2,499 yearly for 30 tenants. Purchases are disabled in this build. Manual assignments are complimentary and never charge clients. Adding tenants never automatically increases charges.</Text>
      <Text style={[styles.sectionTitle, { color: colors.foreground, marginTop: 24 }]}>Support requests</Text>
      {supportQuery.isError ? <Text style={{ color: colors.mutedForeground }}>Could not load support requests.</Text> : null}
      {(supportQuery.data?.requests ?? []).map(ticket => (
        <View key={ticket.id} style={[styles.packageCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={{ color: colors.primary }}>{ticket.status === "priority" ? "PRIORITY" : ticket.status.toUpperCase()}</Text>
          <Text style={{ color: colors.foreground }}>{ticket.email}</Text>
          <Text style={{ color: colors.foreground }}>{ticket.note}</Text>
          <Text style={{ color: colors.mutedForeground }}>{new Date(ticket.createdAt).toLocaleDateString("en-IN")}</Text>
          {ticket.status !== "resolved" ? <Pressable disabled={updateSupport.isPending} onPress={async () => {
            try {
              await updateSupport.mutateAsync({ id: ticket.id, data: { status: "resolved" } });
              await queryClient.invalidateQueries({ queryKey: getListSupportRequestsQueryKey() });
            } catch (error) { Alert.alert("Could not resolve request", errorText(error)); }
          }}><Text style={{ color: colors.primary }}>Mark resolved</Text></Pressable> : null}
        </View>
      ))}
      {!supportQuery.isPending && !supportQuery.isError && !supportQuery.data?.requests.length ? <Text style={{ color: colors.mutedForeground }}>No support requests yet.</Text> : null}
    </ScrollView>
  );
}

function AdminField({
  label,
  value,
  onChangeText,
  keyboardType,
  colors,
  editable = true,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  keyboardType?: "default" | "number-pad";
  colors: ReturnType<typeof useColors>;
  editable?: boolean;
}) {
  return (
    <View style={styles.field}>
      <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>{label}</Text>
      <TextInput
        value={value}
        editable={editable}
        onChangeText={onChangeText}
        keyboardType={keyboardType}
        style={[styles.input, { color: colors.foreground, borderColor: colors.border, backgroundColor: colors.background }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingBottom: 110, gap: 14 },
  loading: { flex: 1, alignItems: "center", justifyContent: "center" },
  eyebrow: { fontSize: 10, letterSpacing: 1.3, fontWeight: "700", marginTop: 5 },
  heading: { fontSize: 26, lineHeight: 32, letterSpacing: -0.5, fontWeight: "700", marginTop: -8 },
  intro: { fontSize: 13, lineHeight: 19, marginTop: -7 },
  sectionHeader: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", marginTop: 8 },
  sectionTitle: { fontSize: 18, fontWeight: "700" },
  count: { fontSize: 11 },
  clientCard: { borderWidth: 1, borderRadius: 18, padding: 14, gap: 12 },
  clientTop: { flexDirection: "row", alignItems: "center", gap: 10 },
  clientName: { fontSize: 14, fontWeight: "700" },
  clientEmail: { fontSize: 11, marginTop: 3 },
  clientUsage: { fontSize: 11, marginTop: 5 },
  status: { alignItems: "center", gap: 2 },
  statusText: { fontSize: 10, fontWeight: "700" },
  packageLabel: { fontSize: 9, letterSpacing: 0.9, fontWeight: "700" },
  planButtons: { flexDirection: "row", gap: 7 },
  planChip: { flex: 1, borderWidth: 1, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 9 },
  planChipText: { fontSize: 11, fontWeight: "700" },
  planChipMeta: { fontSize: 9, marginTop: 4 },
  empty: { borderWidth: 1, borderRadius: 16, padding: 18, gap: 9, alignItems: "center" },
  emptyText: { fontSize: 12, lineHeight: 17, textAlign: "center" },
  packageCard: { borderWidth: 1, borderRadius: 18, padding: 14, gap: 11 },
  packageTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  packageId: { fontSize: 10, fontWeight: "700", letterSpacing: 1 },
  activeControl: { flexDirection: "row", alignItems: "center", gap: 5 },
  activeLabel: { fontSize: 11 },
  twoFields: { flexDirection: "row", gap: 10 },
  field: { flex: 1, gap: 5 },
  fieldLabel: { fontSize: 10, fontWeight: "600" },
  input: { minHeight: 42, borderWidth: 1, borderRadius: 11, paddingHorizontal: 10, fontSize: 13 },
  saveButton: { minHeight: 42, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  saveText: { color: "#fff", fontSize: 12, fontWeight: "700" },
  notice: { fontSize: 11, lineHeight: 16, textAlign: "center", marginTop: 4 },
});
