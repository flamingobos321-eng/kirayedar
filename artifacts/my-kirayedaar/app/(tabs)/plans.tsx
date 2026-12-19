import { Feather } from "@expo/vector-icons";
import { useGetAccountProfile, useListPlans } from "@workspace/api-client-react";
import React from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";
import { useColors } from "@/hooks/useColors";
import { BillingHistoryPanel as BillingPanel } from "@/components/BillingHistoryPanel";
import { PlanOverview as PricingPlans } from "@/components/PlanOverview";

export default function PlansScreen() {
  const colors = useColors();
  const profileQuery = useGetAccountProfile();
  const plansQuery = useListPlans();

  if (profileQuery.isPending || plansQuery.isPending) {
    return <View style={[styles.loading, { backgroundColor: colors.background }]}><ActivityIndicator color={colors.primary} /></View>;
  }
  if (profileQuery.isError || plansQuery.isError || !profileQuery.data) {
    return <View style={[styles.loading, { backgroundColor: colors.background, padding: 24 }]}><Text style={{ color: colors.foreground, textAlign: "center" }}>Could not load your package details.</Text></View>;
  }

  const profile = profileQuery.data;
  const currentPlan = plansQuery.data?.plans.find((plan) => plan.id === profile.planId);
  const allPlans = plansQuery.data?.plans ?? [];
  const legacyPlans = allPlans.filter((plan) => plan.legacy || plan.id === "five" || plan.id === "twenty");
  const hasLegacySubscription = Boolean(profile.billingManaged) || legacyPlans.some((plan) => plan.id === profile.planId);
  const allowance = profile.planId === "basic" ? profile.tenantAllowance ?? 1 : currentPlan?.maxTenants ?? 0;

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.page}>
      <Text style={[styles.eyebrow, { color: colors.mutedForeground }]}>PRICING IN INR</Text>
      <Text style={[styles.heading, { color: colors.foreground }]}>Packages</Text>
      <Text style={[styles.intro, { color: colors.mutedForeground }]}>Start free with one tenant. Pay monthly or yearly when you grow.</Text>

      <View style={[styles.usageCard, { backgroundColor: colors.foreground }]}>
        <View style={{ flex: 1 }}>
          <Text style={styles.usageLabel}>YOUR CURRENT PACKAGE</Text>
          <Text style={styles.usageName}>{currentPlan?.name ?? "Unavailable"}</Text>
          <Text style={styles.usageDetail}>
            {profile.tenantCount} of {allowance} tenants
            {profile.planId === "free" ? " · Free" : ""}
          </Text>
        </View>
        <Feather name="layers" size={25} color="#E8B99E" />
      </View>

      {profile.subscriptionStatus === "paused" ? (
        <View style={[styles.statusNotice, { backgroundColor: colors.accent }]}>
          <Feather name="alert-circle" size={17} color={colors.primary} />
          <Text style={[styles.noticeText, { color: colors.accentForeground }]}>This account is paused. Tenant records remain saved, but adding and editing are disabled.</Text>
        </View>
      ) : null}

      <PricingPlans plans={allPlans.filter((plan) => plan.active || plan.id === profile.planId)} profile={profile} />

      <BillingPanel plans={legacyPlans.filter((plan) => plan.id === profile.planId)} profile={profile} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingBottom: 110, gap: 15 },
  loading: { flex: 1, justifyContent: "center", alignItems: "center" },
  eyebrow: { fontSize: 10, letterSpacing: 1.2, fontWeight: "700", marginTop: 6 },
  heading: { fontSize: 29, fontWeight: "700", letterSpacing: -0.7, marginTop: -6 },
  intro: { fontSize: 13, lineHeight: 19, marginTop: -7, marginBottom: 2 },
  usageCard: { borderRadius: 20, padding: 19, flexDirection: "row", alignItems: "center" },
  usageLabel: { color: "#D8A78F", fontSize: 9, letterSpacing: 1, fontWeight: "700" },
  usageName: { color: "#FFFFFF", fontSize: 20, fontWeight: "700", marginTop: 5 },
  usageDetail: { color: "#D0DAD6", fontSize: 12, marginTop: 4 },
  statusNotice: { borderRadius: 15, padding: 13, flexDirection: "row", gap: 9, alignItems: "flex-start" },
  planCard: { borderRadius: 20, borderWidth: 1.5, padding: 18, gap: 13 },
  planTop: { flexDirection: "row", alignItems: "center", gap: 10 },
  planName: { fontSize: 17, fontWeight: "700" },
  planDescription: { fontSize: 12, marginTop: 4 },
  currentPill: { paddingHorizontal: 9, paddingVertical: 6, borderRadius: 20 },
  currentText: { fontSize: 9, fontWeight: "700", letterSpacing: 0.7 },
  priceRow: { flexDirection: "row", alignItems: "baseline", gap: 5 },
  price: { fontSize: 30, fontWeight: "700", letterSpacing: -0.7 },
  perMonth: { fontSize: 12 },
  inactive: { fontSize: 11 },
  notice: { borderRadius: 15, padding: 13, flexDirection: "row", gap: 9, alignItems: "flex-start" },
  noticeText: { flex: 1, fontSize: 11, lineHeight: 16 },
});
