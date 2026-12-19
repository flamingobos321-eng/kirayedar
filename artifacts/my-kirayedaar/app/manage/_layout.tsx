import { Stack } from "expo-router";
import React from "react";
import { useColors } from "@/hooks/useColors";

export default function ManageLayout() {
  const colors = useColors();
  return (
    <Stack
      screenOptions={{
        headerBackTitle: "Back",
        headerShadowVisible: false,
        headerStyle: { backgroundColor: colors.background },
        headerTitleStyle: { color: colors.foreground, fontWeight: "700" },
        headerTintColor: colors.primary,
      }}
    >
      <Stack.Screen name="index" options={{ title: "Workspace" }} />
      <Stack.Screen name="properties" options={{ title: "Properties" }} />
      <Stack.Screen name="payments" options={{ title: "Rent payments" }} />
      <Stack.Screen name="expenses" options={{ title: "Expenses" }} />
      <Stack.Screen name="reminders" options={{ title: "Reminders" }} />
      <Stack.Screen name="reports" options={{ title: "Reports" }} />
      <Stack.Screen name="support" options={{ title: "Support" }} />
    </Stack>
  );
}
