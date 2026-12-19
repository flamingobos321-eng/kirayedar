import React from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { useGetBilling, type ClientAccount, type Plan } from "@workspace/api-client-react";
import { useColors } from "@/hooks/useColors";

export function BillingHistoryPanel({ profile }: { plans: Plan[]; profile: ClientAccount }) {
  const colors = useColors();
  const query = useGetBilling({ query: { retry: 1 } });
  const billing = query.data;
  return (
    <View style={{ padding: 18, gap: 12, borderRadius: 18, backgroundColor: colors.secondary }}>
      <Text style={{ fontSize: 18, fontWeight: "700", color: colors.foreground }}>Billing history</Text>
      <Text style={{ color: colors.mutedForeground }}>
        Purchases are disabled in this build. No payment or automatic charge increase can be started here.
      </Text>
      {query.isPending ? <ActivityIndicator color={colors.primary} /> : null}
      {query.isError ? <Text accessibilityRole="alert" style={{ color: colors.destructive }}>Stored billing history could not be loaded. Your package has not been changed.</Text> : null}
      {billing?.accessRestricted ? (
        <Text testID="billing-history-restricted" style={{ color: colors.foreground }}>Billing history is restricted during account review. Contact support about any outstanding billing.</Text>
      ) : billing ? (
        <>
          <Text style={{ color: colors.foreground }}>Current package: {profile.planId}</Text>
          {billing.paidThrough ? <Text style={{ color: colors.foreground }}>Previously verified paid access until: {new Date(billing.paidThrough).toLocaleDateString("en-IN")}</Text> : null}
          <Text style={{ color: colors.mutedForeground }}>These are stored records, not a live renewal or cancellation confirmation.</Text>
          {billing.receipts.length === 0 ? <Text style={{ color: colors.mutedForeground }}>No stored payment receipts.</Text> : null}
          {billing.receipts.map(receipt => (
            <View key={receipt.id} style={{ borderTopWidth: 1, borderColor: colors.border, paddingTop: 10 }}>
              <Text style={{ color: colors.foreground }}>{receipt.currency.toUpperCase()} {receipt.amount} · {receipt.status}</Text>
              <Text style={{ color: colors.mutedForeground }}>{new Date(receipt.createdAt).toLocaleDateString("en-IN")}</Text>
            </View>
          ))}
        </>
      ) : null}
      <Pressable accessibilityRole="button" testID="refresh-billing" onPress={() => void query.refetch()} disabled={query.isFetching} style={{ paddingVertical: 10 }}>
        <Text style={{ color: colors.primary, fontWeight: "700" }}>{query.isFetching ? "Loading…" : "Refresh stored history"}</Text>
      </Pressable>
    </View>
  );
}
