import React from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, useColorScheme, View } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { BrandLogo } from '@/components/BrandLogo';
import { Feather } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { Redirect, Tabs, useSegments } from 'expo-router';
import { useGetAccountProfile } from '@workspace/api-client-react';
import { useAuth } from '@clerk/expo';

function ClassicTabLayout() {
  const colors = useColors();
  const { isLoaded, isSignedIn } = useAuth();
  const segments = useSegments();
  const profileQuery = useGetAccountProfile({ query: { enabled: Boolean(isSignedIn), refetchInterval: 30000 } });
  const isOwner = profileQuery.data?.role === 'owner';
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const isIOS = Platform.OS === 'ios';
  const isWeb = Platform.OS === 'web';

  if (isLoaded && !isSignedIn) return <Redirect href="/(auth)/sign-in" />;
  if (!isLoaded || profileQuery.isPending) {
    return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background }}><ActivityIndicator color={colors.primary} /></View>;
  }
  if (profileQuery.isError || !profileQuery.data) {
    return <View style={{ flex: 1, gap: 16, padding: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background }}>
      <Text style={{ color: colors.foreground }}>Could not load your account. Please retry.</Text>
      <Pressable accessibilityRole="button" onPress={() => profileQuery.refetch()}><Text style={{ color: colors.primary }}>Retry</Text></Pressable>
    </View>;
  }
  const onOwnerScreen = segments[1] === 'admin';
  if (isOwner && !onOwnerScreen) return <Redirect href="/(tabs)/admin" />;
  if (!isOwner && onOwnerScreen) return <Redirect href="/(tabs)" />;

  return (
    <Tabs
      initialRouteName={isOwner ? 'admin' : 'index'}
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.mutedForeground,
        headerShown: true,
        headerTitle: () => <BrandLogo height={34} />,
        headerTitleAlign: 'center',
        headerTitleStyle: { color: colors.foreground, fontWeight: '700' },
        headerShadowVisible: false,
        headerStyle: { backgroundColor: colors.background },
        sceneStyle: { backgroundColor: colors.background },
        tabBarStyle: {
          position: 'absolute',
          backgroundColor: isIOS ? 'transparent' : colors.background,
          borderTopWidth: isWeb ? 1 : 0,
          borderTopColor: colors.border,
          elevation: 0,
          ...(isWeb ? { height: 84 } : {}),
        },
        tabBarBackground: () =>
          isIOS ? (
            <BlurView
              intensity={100}
              tint={isDark ? 'dark' : 'light'}
              style={StyleSheet.absoluteFill}
            />
          ) : isWeb ? (
            <View
              style={[
                StyleSheet.absoluteFill,
                { backgroundColor: colors.background },
              ]}
            />
          ) : null,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          href: isOwner ? null : '/(tabs)',
          title: 'Home',
          tabBarIcon: ({ color }) =>
            isIOS ? (
              <Feather name="home" size={22} color={color} />
            ) : (
              <Feather name="home" size={22} color={color} />
            ),
        }}
      />
      <Tabs.Screen
        name="tenants"
        options={{
          href: isOwner ? null : '/(tabs)/tenants',
          title: 'Tenants',
          tabBarIcon: ({ color }) => <Feather name="users" size={21} color={color} />,
        }}
      />
      <Tabs.Screen
        name="plans"
        options={{
          href: isOwner ? null : '/(tabs)/plans',
          title: 'Plans',
          tabBarIcon: ({ color }) => <Feather name="layers" size={21} color={color} />,
        }}
      />
      <Tabs.Screen
        name="admin"
        options={{
          href: isOwner ? '/(tabs)/admin' : null,
          title: 'Owner dashboard',
          tabBarIcon: ({ color }) => <Feather name="settings" size={20} color={color} />,
        }}
      />
    </Tabs>
  );
}

export default function TabLayout() {
  return <ClassicTabLayout />;
}
