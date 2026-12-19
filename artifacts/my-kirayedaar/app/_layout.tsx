import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ClerkLoaded, ClerkLoading, ClerkProvider, useAuth } from '@clerk/expo';
import { tokenCache } from '@clerk/expo/token-cache';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  useFonts,
} from '@expo-google-fonts/inter';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { TenantProvider } from '@/state/tenants';
import { setAuthTokenGetter, setBaseUrl, useGetAccountProfile } from '@workspace/api-client-react';
import { ReminderSync } from '@/components/ReminderSync';
import Constants from 'expo-constants';
import { View } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { Loading, ErrorState } from '@/components/manage/kit';
import { AuthServiceGate, AuthStartupNotice } from '@/components/AuthStartupNotice';

// Retain font gating, but bound its wait. Splash failures must not become
// unhandled rejections before the first screen.
void SplashScreen.preventAutoHideAsync().catch(() => {
  console.warn('Startup splash could not be retained.');
});

const queryClient = new QueryClient();

function dismissStartupSplash() {
  void SplashScreen.hideAsync().catch(() => {
    console.warn('Startup splash could not be hidden.');
  });
}

const apiUrl = process.env.EXPO_PUBLIC_API_URL || Constants.expoConfig?.extra?.apiUrl;
if (typeof apiUrl === 'string' && apiUrl) {
  setBaseUrl(apiUrl);
} else if (process.env.EXPO_PUBLIC_DOMAIN) {
  setBaseUrl(`https://${process.env.EXPO_PUBLIC_DOMAIN}`);
}

function RootLayoutNav() {
  const { isSignedIn } = useAuth();
  const profileQuery = useGetAccountProfile({ query: { enabled: Boolean(isSignedIn) } });
  // Preserve cold deep links until the server role resolves, but never render
  // the requested screen before that role is known.
  const canEnterLandlordRoutes = Boolean(isSignedIn && (!profileQuery.data || profileQuery.data.role === 'landlord'));
  return (
    <Stack screenOptions={{ headerBackTitle: 'Back' }}
      screenLayout={({ children }) => isSignedIn && !profileQuery.data
        ? profileQuery.isError ? <ErrorState onRetry={() => profileQuery.refetch()} /> : <Loading />
        : children}>
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="(auth)" options={{ headerShown: false }} />
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="privacy" options={{ title: 'Privacy' }} />
      <Stack.Protected guard={Boolean(isSignedIn)}>
        <Stack.Screen name="account-deletion" options={{ title: 'Account deletion' }} />
      </Stack.Protected>
      <Stack.Protected guard={Boolean(isSignedIn && (!profileQuery.data || profileQuery.data.role === 'owner'))}>
        <Stack.Screen name="deletion-admin" options={{ title: 'Deletion review' }} />
        <Stack.Screen name="tenant-privacy-admin" options={{ title: 'Tenant privacy review' }} />
      </Stack.Protected>
      <Stack.Protected guard={canEnterLandlordRoutes}>
        <Stack.Screen name="tenant/form" />
        <Stack.Screen name="tenant/[id]" />
        <Stack.Screen name="manage" options={{ headerShown: false }} />
      </Stack.Protected>
    </Stack>
  );
}

function AuthTokenBridge() {
  const { getToken, userId } = useAuth();
  const previousUserId = useRef<string | null | undefined>(undefined);

  useLayoutEffect(() => {
    setAuthTokenGetter(() => getToken());
    if (previousUserId.current !== userId) queryClient.clear();
    previousUserId.current = userId;
    return () => setAuthTokenGetter(null);
  }, [getToken, userId]);

  return null;
}

function AppContent() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });
  const [fontWaitTimedOut, setFontWaitTimedOut] = useState(false);

  useEffect(() => {
    if (fontsLoaded || fontError) return;
    const timer = setTimeout(() => setFontWaitTimedOut(true), 10_000);
    return () => clearTimeout(timer);
  }, [fontsLoaded, fontError]);

  useEffect(() => {
    // Normal startup still waits for fonts (including the error case).
    // At the deadline reveal the system-font failure screen, not a blank view.
    if (fontsLoaded || fontError || fontWaitTimedOut) dismissStartupSplash();
  }, [fontsLoaded, fontError, fontWaitTimedOut]);

  if (!fontsLoaded && !fontError) return <AuthStartupNotice phase="assets" />;

  const publishableKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY || Constants.expoConfig?.extra?.clerkPublishableKey;
  if (typeof publishableKey !== 'string' || !publishableKey) {
    return <AuthStartupNotice phase="configuration" unavailable />;
  }

  return (
        <AuthServiceGate>
        <ClerkProvider
          publishableKey={publishableKey}
          tokenCache={tokenCache}
          proxyUrl={process.env.EXPO_PUBLIC_CLERK_PROXY_URL ?? undefined}
        >
          <ClerkLoading>
            <AuthStartupNotice />
          </ClerkLoading>
          <ClerkLoaded>
            <QueryClientProvider client={queryClient}>
              <GestureHandlerRootView style={{ flex: 1 }}>
                <KeyboardProvider>
                  <AuthTokenBridge />
                  <ReminderSync />
                  <TenantProvider>
                    <RootLayoutNav />
                  </TenantProvider>
                </KeyboardProvider>
              </GestureHandlerRootView>
            </QueryClientProvider>
          </ClerkLoaded>
        </ClerkProvider>
        </AuthServiceGate>
  );
}

export default function RootLayout() {
  const colors = useColors();

  return (
    <SafeAreaProvider>
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <ErrorBoundary onError={dismissStartupSplash}>
          <AppContent />
        </ErrorBoundary>
      </View>
    </SafeAreaProvider>
  );
}
