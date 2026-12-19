import { Feather } from "@expo/vector-icons";
import { useGetManagement } from "@workspace/api-client-react";
import { useRouter, type Href } from "expo-router";
import React from "react";
import { Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { ErrorState, Hero, Loading, Page, inr, thisMonth } from "@/components/manage/kit";
import { useColors } from "@/hooks/useColors";

type Tile = { href: Href; icon: keyof typeof Feather.glyphMap; title: string; meta: string; locked?: boolean };

export default function WorkspaceHub() {
  const colors = useColors();
  const router = useRouter();
  const query = useGetManagement();
  if (query.isPending) return <Loading />;
  if (query.isError || !query.data) return <ErrorState onRetry={() => query.refetch()} />;
  const ws = query.data;
  const month = thisMonth();
  const collected = ws.records.filter((r) => r.kind === "payments" && r.month === month).reduce((s, r) => s + r.amount, 0);
  const spent = ws.records.filter((r) => r.kind === "expenses" && r.date.startsWith(month)).reduce((s, r) => s + r.amount, 0);
  const count = (kind: string) => ws.records.filter((r) => r.kind === kind).length;

  const tiles: Tile[] = [
    { href: "/manage/payments", icon: "credit-card", title: "Rent payments", meta: `${count("payments")} entries` },
    { href: "/manage/properties", icon: "home", title: "Properties", meta: `${count("properties")} saved` },
    { href: "/manage/reminders", icon: "bell", title: "Reminders", meta: `${ws.reminders.length} in inbox` },
    { href: "/manage/expenses", icon: "file-minus", title: "Expenses", meta: ws.canExpenses ? `${count("expenses")} entries` : "Basic and above", locked: !ws.canExpenses },
    { href: "/manage/reports", icon: "download", title: "Reports", meta: ws.canReports ? "CSV export" : "Plus and above", locked: !ws.canReports },
    { href: "/manage/support", icon: "life-buoy", title: "Support", meta: ws.prioritySupport ? "Priority queue" : "Standard queue" },
  ];

  return (
    <Page refresh={<RefreshControl refreshing={query.isRefetching} onRefresh={() => query.refetch()} tintColor={colors.primary} />}>
      <Hero eyebrow="THIS MONTH" title={`${inr(collected)} collected`} copy={`${inr(spent)} in expenses recorded · ${month}`} icon="activity" />
      <View style={styles.grid}>
        {tiles.map((t) => (
          <Pressable key={t.title} testID={`hub-${t.title}`} onPress={() => router.push(t.href)} style={({ pressed }) => [styles.tile, { backgroundColor: colors.card, borderColor: colors.border, opacity: pressed ? 0.8 : 1 }]}>
            <View style={styles.tileTop}>
              <View style={[styles.icon, { backgroundColor: t.locked ? colors.muted : colors.secondary }]}><Feather name={t.icon} size={17} color={t.locked ? colors.mutedForeground : colors.foreground} /></View>
              {t.locked ? <Feather name="lock" size={13} color={colors.mutedForeground} /> : null}
            </View>
            <Text style={[styles.title, { color: colors.foreground }]}>{t.title}</Text>
            <Text style={[styles.meta, { color: colors.mutedForeground }]}>{t.meta}</Text>
          </Pressable>
        ))}
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 11 },
  tile: { width: "48%", flexGrow: 1, borderWidth: 1, borderRadius: 18, padding: 14, minHeight: 118, gap: 6 },
  tileTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 },
  icon: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 14, fontWeight: "700" },
  meta: { fontSize: 11 },
});
