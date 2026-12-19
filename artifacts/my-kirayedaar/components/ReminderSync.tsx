import { useAuth } from "@clerk/expo";
import { useGetAccountProfile, useGetManagement } from "@workspace/api-client-react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect } from "react";
import { Platform } from "react-native";
import { cancelLocalReminders, scheduleLocalReminders } from "@/lib/localReminders";

export const reminderPreferenceKey = (userId: string) => `kiraydar-reminder-opt-in:${userId}`;

/** Updates opted-in device alerts after ledger edits; clears them on sign-out. */
export function ReminderSync() {
  const { userId, isLoaded } = useAuth();
  const profile = useGetAccountProfile({ query: { enabled: isLoaded && Boolean(userId) } });
  const isOwner = profile.data?.role === "owner";
  const query = useGetManagement({ query: {
    enabled: isLoaded && Boolean(userId) && profile.data?.role === "landlord" && Platform.OS !== "web",
    refetchInterval: 60000,
  } });
  const signature = JSON.stringify(query.data?.reminders ?? []);
  const enabledPlan = query.data?.canExpenses;
  useEffect(() => {
    if (Platform.OS === "web") return;
    let active = true;
    async function sync() {
       if (!userId || isOwner) { await cancelLocalReminders(); return; }
      if (!query.data) return;
      const optedIn = await AsyncStorage.getItem(reminderPreferenceKey(userId));
      if (!active) return;
      if (optedIn !== "true" || !enabledPlan) { await cancelLocalReminders(); return; }
      await scheduleLocalReminders(JSON.parse(signature), false);
    }
    void sync().catch(error => console.warn("Device reminders could not refresh:", error instanceof Error ? error.message : "Unknown error"));
    return () => { active = false; };
   }, [userId, isOwner, signature, enabledPlan]);
  return null;
}
