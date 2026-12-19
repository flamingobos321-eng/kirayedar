import { useGetAccountProfile, useGetManagement, type RentReminder } from "@workspace/api-client-react";
import React, { useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { Button, Empty, ErrorState, Hero, Loading, Notice, Page, SectionTitle, errorText, inr } from "@/components/manage/kit";
import { useColors } from "@/hooks/useColors";
import { cancelLocalReminders, localNotificationsSupported, openWhatsApp, scheduleLocalReminders, shareReminder } from "@/lib/localReminders";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useAuth } from "@clerk/expo";
import { reminderPreferenceKey } from "@/components/ReminderSync";

const LABEL: Record<RentReminder["type"], string> = { due: "DUE SOON", overdue: "OVERDUE", lease: "LEASE ENDING" };

export default function RemindersScreen() {
  const { userId } = useAuth();
  const colors = useColors();
  const query = useGetManagement();
  const profile = useGetAccountProfile();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");

  if (query.isPending || profile.isPending) return <Loading />;
  if (query.isError || !query.data) return <ErrorState onRetry={() => query.refetch()} />;
  const reminders = [...query.data.reminders].sort((a, b) => (a.type === "overdue" ? -1 : 0) - (b.type === "overdue" ? -1 : 0) || a.date.localeCompare(b.date));
  const isFree = profile.data?.planId === "free";

  const whatsapp = async (r: RentReminder) => {
    try {
      const opened = await openWhatsApp(r);
      if (!opened) Alert.alert("No valid phone number", "Add a 10-digit number on the tenant record, or use Share instead.");
    } catch { Alert.alert("Could not open WhatsApp", "Use Share to send the message another way."); }
  };

  const enable = async () => {
    setBusy(true); setStatus("");
    try {
      const n = await scheduleLocalReminders(reminders);
      if (userId) await AsyncStorage.setItem(reminderPreferenceKey(userId), "true");
      setStatus(n ? `${n} reminder${n === 1 ? "" : "s"} scheduled on this device for you. Tenants are not contacted.` : "No upcoming reminders to schedule.");
    } catch (e) { setStatus(errorText(e, "Could not schedule notifications.")); }
    finally { setBusy(false); }
  };

  const disable = async () => {
    setBusy(true);
    try {
      if (userId) await AsyncStorage.removeItem(reminderPreferenceKey(userId));
      await cancelLocalReminders(); setStatus("Device reminders turned off.");
    }
    catch (e) { setStatus(errorText(e, "Could not turn off reminders.")); }
    finally { setBusy(false); }
  };

  return (
    <Page>
      <Hero eyebrow="REMINDER INBOX" title={`${reminders.length} to follow up`} copy="Messages are sent by you, from your own WhatsApp or share sheet. The app never sends SMS or email." icon="bell" />
      {isFree ? (
        <Notice tone="warn" text="Free keeps a manual ledger only. Device reminder automation starts on Basic. You can still message tenants yourself below." />
      ) : localNotificationsSupported ? (
        <View style={{ gap: 9 }}>
          <Notice text="Opt in to notifications on this phone. Alerts refresh when the app syncs your ledger. Up to 60 alerts are scheduled, combining overdue months per tenant. Nothing is sent to tenants." />
          <View style={styles.pair}>
            <View style={{ flex: 1 }}><Button label="Turn on device alerts" icon="bell" onPress={enable} busy={busy} /></View>
            <View style={{ flex: 1 }}><Button label="Turn off" icon="bell-off" variant="soft" onPress={disable} disabled={busy} /></View>
          </View>
        </View>
      ) : (
        <Notice text="Device notifications are available in the mobile app. On the web, check this inbox regularly." />
      )}
      {status ? <Text style={[styles.status, { color: colors.mutedForeground }]}>{status}</Text> : null}
      <SectionTitle title="Inbox" />
      {reminders.length === 0 ? <Empty icon="check-circle" title="All caught up" copy="No rent is due or overdue and no leases end soon." /> : reminders.map((r) => (
        <View key={`${r.tenantId}-${r.type}-${r.date}`} style={[styles.card, { backgroundColor: colors.card, borderColor: r.type === "overdue" ? colors.primary : colors.border }]}>
          <View style={styles.top}>
            <Text style={[styles.tag, { backgroundColor: r.type === "overdue" ? colors.primary : colors.accent, color: r.type === "overdue" ? colors.primaryForeground : colors.accentForeground }]}>{LABEL[r.type]}</Text>
            <Text style={[styles.date, { color: colors.mutedForeground }]}>{r.date}</Text>
          </View>
          <Text style={[styles.name, { color: colors.foreground }]}>{r.name}</Text>
          <Text style={[styles.meta, { color: colors.mutedForeground }]}>{r.type === "lease" ? "Lease end date" : inr(r.amount)}{r.phone ? ` · ${r.phone}` : " · no phone saved"}</Text>
          <View style={styles.actions}>
            <Pressable onPress={() => whatsapp(r)} style={[styles.action, { backgroundColor: colors.secondary }]}><Feather name="message-circle" size={15} color={colors.foreground} /><Text style={[styles.actionText, { color: colors.foreground }]}>WhatsApp</Text></Pressable>
            <Pressable onPress={() => shareReminder(r).catch(() => undefined)} style={[styles.action, { backgroundColor: colors.muted }]}><Feather name="share-2" size={15} color={colors.foreground} /><Text style={[styles.actionText, { color: colors.foreground }]}>Share</Text></Pressable>
          </View>
        </View>
      ))}
    </Page>
  );
}

const styles = StyleSheet.create({
  pair: { flexDirection: "row", gap: 9 },
  status: { fontSize: 11.5, lineHeight: 17 },
  card: { borderWidth: 1, borderRadius: 17, padding: 14, gap: 5 },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  tag: { fontSize: 9, fontWeight: "700", letterSpacing: 0.6, paddingHorizontal: 7, paddingVertical: 3, borderRadius: 8, overflow: "hidden" },
  date: { fontSize: 11 },
  name: { fontSize: 15, fontWeight: "700", marginTop: 4 },
  meta: { fontSize: 12 },
  actions: { flexDirection: "row", gap: 8, marginTop: 7 },
  action: { flex: 1, height: 40, borderRadius: 12, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7 },
  actionText: { fontSize: 12, fontWeight: "700" },
});
