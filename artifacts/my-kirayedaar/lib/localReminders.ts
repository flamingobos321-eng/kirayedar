import type { RentReminder } from "@workspace/api-client-react";
import { Linking, Platform, Share } from "react-native";

export function reminderMessage(r: RentReminder): string {
  const amount = `Rs ${r.amount.toLocaleString("en-IN")}`;
  if (r.type === "lease") return `Hello ${r.name}, a gentle reminder that your lease ends on ${r.date}. Please let me know your plans for renewal.`;
  if (r.type === "overdue") return `Hello ${r.name}, rent of ${amount} due on ${r.date} is still pending. Please pay at the earliest and share the confirmation.`;
  return `Hello ${r.name}, a friendly reminder that rent of ${amount} is due on ${r.date}. Thank you.`;
}

export async function openWhatsApp(r: RentReminder): Promise<boolean> {
  const digits = r.phone.replace(/\D/g, "");
  if (digits.length < 10) return false;
  const number = digits.length === 10 ? `91${digits}` : digits;
  const url = `https://wa.me/${number}?text=${encodeURIComponent(reminderMessage(r))}`;
  await Linking.openURL(url);
  return true;
}

export async function shareReminder(r: RentReminder): Promise<void> {
  await Share.share({ message: reminderMessage(r) });
}

export const localNotificationsSupported = Platform.OS !== "web";

/** Schedules on-device notifications for the landlord only. Nothing is sent to tenants. */
export async function scheduleLocalReminders(reminders: RentReminder[], requestPermission = true): Promise<number> {
  if (!localNotificationsSupported) throw new Error("Device notifications are available in the mobile app only.");
  const Notifications = await import("expo-notifications");
  if (Platform.OS === "android") await Notifications.setNotificationChannelAsync("rent-reminders", { name: "Rent and lease reminders", importance: Notifications.AndroidImportance.DEFAULT });
  const permission = requestPermission ? await Notifications.requestPermissionsAsync() : await Notifications.getPermissionsAsync();
  if (!permission.granted) throw new Error("Notification permission was not granted. You can enable it in system settings.");
  await cancelLocalReminders();
  let count = 0;
  const now = Date.now();
  // iOS has a 64-pending-notification limit. Keep room for other app alerts.
  const selected = reminders.filter((r, index) => r.type !== "overdue" ||
    !reminders.slice(0, index).some(other => other.tenantId === r.tenantId && other.type === "overdue")).slice(0, 60);
  for (const r of selected) {
    const at = new Date(`${r.date}T09:30:00`);
    const when = at.getTime() > now + 60_000 ? at : new Date(now + 5 * 60_000);
    await Notifications.scheduleNotificationAsync({
      content: {
        data: { kiraydarReminder: true },
        title: r.type === "lease" ? `Lease ending: ${r.name}` : r.type === "overdue" ? `Rent overdue: ${r.name}` : `Rent due: ${r.name}`,
        body: r.type === "lease" ? `Lease ends ${r.date}.` : `Rs ${r.amount.toLocaleString("en-IN")} · ${r.date}. Open My Kirayedar to follow up.`,
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: when, channelId: "rent-reminders" },
    });
    count += 1;
  }
  return count;
}

export async function cancelLocalReminders(): Promise<void> {
  if (!localNotificationsSupported) return;
  const Notifications = await import("expo-notifications");
  const items = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(items.filter(item => item.content.data?.kiraydarReminder === true)
    .map(item => Notifications.cancelScheduledNotificationAsync(item.identifier)));
}
