import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { reloadAppAsync } from 'expo';
import { healthCheck } from '@workspace/api-client-react';
import { useColors } from '@/hooks/useColors';

/** Remains outside ClerkLoaded so failed/blocked auth cannot leave a blank screen. */
export function AuthStartupNotice({ unavailable = false, onRetry, phase = 'authentication' }: {
  unavailable?: boolean;
  onRetry?: () => void;
  phase?: 'authentication' | 'assets' | 'configuration';
}) {
  const colors = useColors();
  const [stalled, setStalled] = useState(false);
  const [restartFailed, setRestartFailed] = useState(false);
  const blocked = stalled || unavailable;
  const heading = phase === 'configuration' ? 'This build needs updated configuration'
    : phase === 'assets' ? blocked ? 'App startup did not finish' : 'Preparing the app'
    : blocked ? 'Sign-in is temporarily unavailable' : 'Opening secure sign-in';
  const copy = phase === 'configuration'
    ? 'Required public app configuration is missing from this build. Install an updated TestFlight build or contact support with your app version and build number.'
    : phase === 'assets'
      ? blocked ? 'Display assets could not finish loading. Close and reopen the app. If this continues, report your TestFlight version and build number.'
        : 'Loading display assets. Secure sign-in will start when they are ready.'
      : blocked ? 'We could not connect to the sign-in service. Check your internet connection and try again. If this continues, contact support with your app version and build number.'
        : 'Please wait while we connect to the sign-in service.';

  useEffect(() => {
    const timeout = setTimeout(() => setStalled(true), 10_000);
    return () => clearTimeout(timeout);
  }, []);

  async function retry() {
    if (onRetry) { onRetry(); return; }
    if (Platform.OS === 'web') {
      window.location.reload();
      return;
    }
    try { await reloadAppAsync(); }
    catch { setRestartFailed(true); }
  }

  return (
    <View style={[styles.page, { backgroundColor: colors.background }]}>
      <View style={styles.content} accessibilityLiveRegion="polite">
        {!stalled && !unavailable && <ActivityIndicator size="large" color={colors.primary} />}
        <Text accessibilityRole="header" style={[styles.heading, { color: colors.foreground }]}>
          {heading}
        </Text>
        <Text style={[styles.copy, { color: colors.mutedForeground }]}>
          {copy}
        </Text>
        {(stalled || unavailable) && (
          <Pressable accessibilityRole="button" onPress={retry}
            style={[styles.button, { backgroundColor: colors.primary, borderRadius: colors.radius }]}>
            <Text style={[styles.buttonText, { color: colors.primaryForeground }]}>
              {onRetry ? 'Try again' : Platform.OS === 'web' ? 'Reload page' : 'Restart app'}
            </Text>
          </Pressable>
        )}
        {restartFailed && <Text style={[styles.copy, { color: colors.mutedForeground }]}>
          Close and reopen the app to retry.
        </Text>}
      </View>
    </View>
  );
}

/**
 * Check ordinary backend availability before starting Clerk. A 503 must
 * show a safe status, not trigger Clerk's unhandled script-loading rejection.
 * This is only a presentation gate: the server remains the authority.
 */
export function AuthServiceGate({ children }: React.PropsWithChildren) {
  const [status, setStatus] = useState<'checking' | 'available' | 'unavailable'>('checking');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10_000);
    healthCheck({ signal: controller.signal })
      .then(() => { if (active) setStatus('available'); })
      .catch(() => { if (active) setStatus('unavailable'); })
      .finally(() => clearTimeout(timeout));
    return () => { active = false; clearTimeout(timeout); controller.abort(); };
  }, [attempt]);

  if (status === 'available') return children;
  return <AuthStartupNotice key={attempt} unavailable={status === 'unavailable'} onRetry={() => {
    setStatus('checking');
    setAttempt(value => value + 1);
  }} />;
}

const styles = StyleSheet.create({
  page: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  content: { width: '100%', maxWidth: 420, gap: 18, alignItems: 'center' },
  heading: { fontSize: 25, lineHeight: 32, fontWeight: '700', textAlign: 'center' },
  copy: { fontSize: 16, lineHeight: 24, textAlign: 'center' },
  button: { minHeight: 48, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 24, paddingVertical: 12 },
  buttonText: { fontSize: 16, fontWeight: '600' },
});
