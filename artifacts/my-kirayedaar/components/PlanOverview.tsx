import React, { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import type { ClientAccount, Plan } from "@workspace/api-client-react";
import { useColors } from "@/hooks/useColors";

const ORDER = ["free", "basic", "plus", "portfolio"];

/** Informational catalog only; no hosted checkout or purchase mutation. */
export function PlanOverview({ plans, profile }: { plans: Plan[]; profile: ClientAccount }) {
  const colors = useColors();
  const [annual, setAnnual] = useState(false);
  const list = plans.filter(plan => !plan.legacy && ORDER.includes(plan.id))
    .sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id));
  return (
    <View style={{ gap: 13 }}>
      <Text accessibilityRole="alert" style={{ color: colors.mutedForeground }}>Purchases are currently disabled. Plan information below does not activate or change a subscription.</Text>
      <View style={{ flexDirection: "row", backgroundColor: colors.muted, padding: 4, borderRadius: 14 }}>
        {[false, true].map(value => (
          <Pressable accessibilityRole="button" accessibilityState={{ selected: annual === value }} key={String(value)} onPress={() => setAnnual(value)}
            style={{ flex: 1, padding: 12, borderRadius: 11, alignItems: "center", backgroundColor: annual === value ? colors.card : colors.muted }}>
            <Text style={{ fontWeight: "700", color: annual === value ? colors.foreground : colors.mutedForeground }}>{value ? "Yearly" : "Monthly"}</Text>
          </Pressable>
        ))}
      </View>
      {list.map(plan => {
        const current = plan.id === profile.planId;
        const amount = annual ? plan.annualPriceRupees ?? plan.monthlyPriceRupees * 12 : plan.monthlyPriceRupees;
        return (
          <View key={plan.id} style={{ padding: 18, gap: 10, borderRadius: 20, borderWidth: 1.5, borderColor: current ? colors.primary : colors.border, backgroundColor: colors.card }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
              <Text style={{ fontSize: 18, fontWeight: "700", color: colors.foreground }}>{plan.name}</Text>
              {current ? <Text style={{ color: colors.primary, fontWeight: "700" }}>CURRENT</Text> : null}
            </View>
            <Text style={{ color: colors.mutedForeground }}>{plan.perTenant ? "Choose 1–9 tenant places when purchasing becomes available" : `Up to ${plan.maxTenants} tenant${plan.maxTenants === 1 ? "" : "s"}`}</Text>
            <Text style={{ fontSize: 26, fontWeight: "700", color: colors.foreground }}>
              {amount ? `₹${amount.toLocaleString("en-IN")}${plan.perTenant ? "/tenant" : ""}/${annual ? "year" : "month"}` : "Free"}
            </Text>
            {(plan.features ?? []).map(feature => (
              <View key={feature} style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
                <Feather name="check" size={14} color={colors.primary} />
                <Text style={{ color: colors.foreground, flex: 1 }}>{feature}</Text>
              </View>
            ))}
            {plan.id !== "free" ? <Text testID={`purchases-disabled-${plan.id}`} style={{ color: colors.mutedForeground }}>Purchasing is not enabled in this build.</Text> : null}
          </View>
        );
      })}
      <Text style={{ color: colors.mutedForeground }}>Prices are informational. Final store prices may differ by capacity or region. Adding tenants never automatically increases your bill.</Text>
    </View>
  );
}
