import AsyncStorage from "@react-native-async-storage/async-storage";
import type { QueryClient } from "@tanstack/react-query";
import { reminderPreferenceKey } from "@/components/ReminderSync";
import { cancelLocalReminders } from "@/lib/localReminders";

const LOCAL_DOCUMENTS_PREFIX = "my-kirayedaar:local-documents:v1:";

/**
 * Removes only the signed-in user's on-device data (local document references
 * and reminder opt-in), cancels app reminders, clears cached server data, then
 * signs out. Never calls AsyncStorage.clear(). Call only from an explicit user action.
 */
export async function clearDeviceAndSignOut({ userId, queryClient, signOut }: {
  userId: string | null | undefined;
  queryClient: QueryClient;
  signOut: () => Promise<unknown>;
}): Promise<void> {
  // Stop authenticated writers/refetches before removing their persisted state.
  await signOut();
  await queryClient.cancelQueries();
  queryClient.clear();
  if (userId) {
    await AsyncStorage.multiRemove([`${LOCAL_DOCUMENTS_PREFIX}${userId}`, reminderPreferenceKey(userId)]);
  }
  await cancelLocalReminders();
}
