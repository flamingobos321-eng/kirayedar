import { useSignIn } from "@clerk/expo";
import { createReviewerPilotTicket, useGetReviewerPilotStatus } from "@workspace/api-client-react";
import { Link, useRouter } from "expo-router";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { BrandLogo } from "@/components/BrandLogo";
import { useColors } from "@/hooks/useColors";

function getErrorMessage(error: unknown) {
  if (error && typeof error === "object" && "errors" in error) {
    const errors = (error as { errors?: { longMessage?: string; message?: string }[] }).errors;
    if (errors?.[0]?.longMessage || errors?.[0]?.message) {
      return errors[0].longMessage ?? errors[0].message ?? "Please try again.";
    }
  }
  return error instanceof Error ? error.message : "Please check your details and try again.";
}

export default function SignInScreen() {
  const colors = useColors();
  const router = useRouter();
  const { signIn } = useSignIn();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [verificationCode, setVerificationCode] = useState("");
  const [verificationPending, setVerificationPending] = useState(false);
  const [reviewerMode, setReviewerMode] = useState(false);
  const pilot = useGetReviewerPilotStatus({ query: { enabled: __DEV__, retry: false } });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const finishSignIn = async () => {
    const { error: finalizeError } = await signIn.finalize();
    if (finalizeError) throw finalizeError;
    router.replace("/");
  };

  const sendVerificationCode = async () => {
    const { error: codeError } = await signIn.mfa.sendEmailCode();
    if (codeError) throw codeError;
    setVerificationPending(true);
    setVerificationCode("");
  };

  const submit = async () => {
    if (!email.trim() || !password) {
      setError("Enter your email and password.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      if (__DEV__ && reviewerMode) {
        if (!pilot.data?.available) throw new Error("Development reviewer access is unavailable.");
        // Direct generated request, not a mutation hook: do not retain the
        // password or sign-in ticket in React Query's mutation cache.
        const { ticket } = await createReviewerPilotTicket({ username: email.trim(), password });
        const { error: ticketError } = await signIn.ticket({ ticket });
        setPassword("");
        if (ticketError) throw ticketError;
        if (signIn.status !== "complete") {
          throw new Error("Reviewer sign-in did not complete. Do not use this flow for store review yet.");
        }
        await finishSignIn();
        return;
      }
      const { error: signInError } = await signIn.password({
        identifier: email.trim(),
        password,
      });
      if (signInError) throw signInError;
      if (signIn.status === "complete") {
        await finishSignIn();
        return;
      }

      if (signIn.status === "needs_client_trust") {
        await sendVerificationCode();
        return;
      }

      if (signIn.status === "needs_second_factor") {
        const emailCodeFactor = signIn.supportedSecondFactors.find(
          (factor) => factor.strategy === "email_code",
        );
        if (emailCodeFactor) {
          await sendVerificationCode();
          return;
        }
        setError("This account requires a verification method not supported on this screen.");
        return;
      }

      setError("Sign-in could not be completed. Try again or contact the app owner.");
    } catch (submitError) {
      setError(getErrorMessage(submitError));
    } finally {
      if (reviewerMode) setPassword("");
      setBusy(false);
    }
  };

  const verifyEmailCode = async () => {
    if (!verificationCode.trim()) {
      setError("Enter the verification code from your email.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      const { error: verifyError } = await signIn.mfa.verifyEmailCode({
        code: verificationCode.trim(),
      });
      if (verifyError) throw verifyError;
      if (signIn.status !== "complete") {
        setError("The code was accepted, but sign-in needs another step.");
        return;
      }
      await finishSignIn();
    } catch (verifyError) {
      setError(getErrorMessage(verifyError));
    } finally {
      setBusy(false);
    }
  };

  const resendVerificationCode = async () => {
    setBusy(true);
    setError("");
    try {
      const { error: codeError } = await signIn.mfa.sendEmailCode();
      if (codeError) throw codeError;
      setVerificationCode("");
    } catch (resendError) {
      setError(getErrorMessage(resendError));
    } finally {
      setBusy(false);
    }
  };

  const startOver = () => {
    signIn.reset();
    setVerificationPending(false);
    setVerificationCode("");
    setError("");
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={styles.page}
      keyboardShouldPersistTaps="handled"
    >
      <BrandLogo height={76} style={styles.brandLogo} />
      <Text style={[styles.title, { color: colors.foreground }]}>
        {verificationPending ? "Verify sign-in" : reviewerMode ? "Development reviewer" : "Welcome back"}
      </Text>
      <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
        {verificationPending
          ? "Check your email for a sign-in code, then enter it below."
          : "Sign in to manage your rental records."}
      </Text>

      {verificationPending ? (
        <View style={styles.fields}>
          <Text style={[styles.label, { color: colors.foreground }]}>Email code</Text>
          <TextInput
            value={verificationCode}
            onChangeText={setVerificationCode}
            autoCapitalize="none"
            autoComplete="one-time-code"
            keyboardType="number-pad"
            placeholder="Enter your code"
            placeholderTextColor={colors.mutedForeground}
            style={[styles.input, { backgroundColor: colors.card, borderColor: colors.border, color: colors.foreground }]}
          />
        </View>
      ) : (
        <View style={styles.fields}>
          <Text style={[styles.label, { color: colors.foreground }]}>{reviewerMode ? "Reviewer username" : "Email"}</Text>
          <TextInput
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType={reviewerMode ? "default" : "email-address"}
            placeholder={reviewerMode ? "Configured development reviewer" : "you@example.com"}
            placeholderTextColor={colors.mutedForeground}
            style={[styles.input, { backgroundColor: colors.card, borderColor: colors.border, color: colors.foreground }]}
          />
          <Text style={[styles.label, { color: colors.foreground }]}>Password</Text>
          <TextInput
            value={password}
            onChangeText={setPassword}
            autoCapitalize="none"
            autoComplete="password"
            secureTextEntry
            placeholder="Your password"
            placeholderTextColor={colors.mutedForeground}
            style={[styles.input, { backgroundColor: colors.card, borderColor: colors.border, color: colors.foreground }]}
          />
        </View>
      )}

      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      <Pressable
        accessibilityRole="button"
        onPress={verificationPending ? verifyEmailCode : submit}
        disabled={busy || (verificationPending && !verificationCode.trim())}
        style={[styles.button, { backgroundColor: colors.primary, opacity: busy ? 0.7 : 1 }]}
      >
        {busy ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.buttonText}>{verificationPending ? "Verify code" : "Sign in"}</Text>
        )}
      </Pressable>
      {__DEV__ && pilot.data?.available && !verificationPending ? (
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={() => { setReviewerMode(!reviewerMode); setEmail(""); setPassword(""); setError(""); }}
          style={styles.footer}
        >
          <Text style={[styles.link, { color: colors.primary }]}>
            {reviewerMode ? "Use normal sign-in" : "Development reviewer sign-in"}
          </Text>
        </Pressable>
      ) : null}
      {verificationPending ? (
        <>
          <Pressable onPress={resendVerificationCode} disabled={busy} style={styles.footer}>
            <Text style={[styles.link, { color: colors.primary }]}>Resend code</Text>
          </Pressable>
          <Pressable onPress={startOver} disabled={busy} style={styles.footer}>
            <Text style={[styles.link, { color: colors.mutedForeground }]}>Use a different account</Text>
          </Pressable>
        </>
      ) : (
        <View style={styles.footer}>
          <Text style={{ color: colors.mutedForeground }}>New to My Kirayedar? </Text>
          <Link href="/(auth)/sign-up" asChild>
            <Pressable><Text style={[styles.link, { color: colors.primary }]}>Create account</Text></Pressable>
          </Link>
        </View>
      )}
      <Text style={[styles.securityNote, { color: colors.mutedForeground }]}>
        Your account keeps your tenant records separate from other clients.
      </Text>
      <Link href="/privacy" asChild>
        <Pressable testID="sign-in-privacy" accessibilityRole="link" accessibilityLabel="Privacy information" style={styles.footer}>
          <Text style={[styles.link, { color: colors.primary }]}>Privacy information</Text>
        </Pressable>
      </Link>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, justifyContent: "center", padding: 26, paddingBottom: 45 },
  brandLogo: { alignSelf: "center", marginBottom: 24 },
  title: { fontSize: 30, fontWeight: "700", letterSpacing: -0.8, textAlign: "center" },
  subtitle: { fontSize: 14, lineHeight: 20, marginTop: 8, marginBottom: 24, textAlign: "center" },
  fields: { gap: 8 },
  label: { fontSize: 12, fontWeight: "700", marginTop: 8 },
  input: { height: 50, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, fontSize: 14 },
  error: { color: "#B94235", fontSize: 12, lineHeight: 18, marginTop: 12 },
  button: { minHeight: 50, borderRadius: 15, alignItems: "center", justifyContent: "center", marginTop: 24 },
  buttonText: { color: "#fff", fontSize: 14, fontWeight: "700" },
  footer: { flexDirection: "row", justifyContent: "center", marginTop: 24 },
  link: { fontSize: 13, fontWeight: "700" },
  securityNote: { textAlign: "center", fontSize: 11, lineHeight: 16, marginTop: 24 },
});
