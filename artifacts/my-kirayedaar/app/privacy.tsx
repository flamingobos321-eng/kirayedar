import { useAuth } from "@clerk/expo";
import { useGetPrivacyInformation } from "@workspace/api-client-react";
import { useRouter } from "expo-router";
import React from "react";
import { RefreshControl, StyleSheet, Text, View } from "react-native";
import { Button, ErrorState, Hero, Loading, Notice, Page } from "@/components/manage/kit";
import { useColors } from "@/hooks/useColors";

export default function PrivacyScreen() {
  const colors = useColors();
  const router = useRouter();
  const { isSignedIn } = useAuth();
  const q = useGetPrivacyInformation();
  if (q.isLoading) return <Loading />;
  if (q.isError || !q.data) return <ErrorState message="Could not load privacy information." onRetry={() => q.refetch()} />;
  return (
    <Page refresh={<RefreshControl refreshing={q.isRefetching} onRefresh={() => q.refetch()} />}>
      <View testID="privacy-screen" />
      <Hero eyebrow="PRIVACY" title="How your rental records are handled" copy="Plain terms for the data you keep in My Kirayedar." icon="shield" />
      {q.data.sections.map((s, i) => (
        <View key={`${s.title}-${i}`} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]} testID={`privacy-section-${i}`}>
          <Text style={[styles.num, { color: colors.mutedForeground }]}>{String(i + 1).padStart(2, "0")}</Text>
          <Text accessibilityRole="header" style={[styles.title, { color: colors.foreground }]}>{s.title}</Text>
          <Text style={[styles.body, { color: colors.foreground }]}>{s.body}</Text>
        </View>
      ))}
      <Notice text={`Support: ${q.data.support}`} />
      {isSignedIn ? <Button testID="privacy-open-deletion" label="Request account deletion" icon="user-x" variant="soft" onPress={() => router.push("/account-deletion")} /> : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 16, padding: 16, gap: 6 },
  num: { fontSize: 10, fontWeight: "700", letterSpacing: 1.2 },
  title: { fontSize: 15, fontWeight: "700" },
  body: { fontSize: 13, lineHeight: 20 },
});
