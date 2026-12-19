import { useSignUp } from "@clerk/expo";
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
import { signupPayload } from "@/lib/signupPayload";

function getErrorMessage(error: unknown) {
  if (error && typeof error === "object" && "errors" in error) {
    const errors = (error as { errors?: { longMessage?: string; message?: string }[] }).errors;
    if (errors?.[0]?.longMessage || errors?.[0]?.message) {
      return errors[0].longMessage ?? errors[0].message ?? "Please try again.";
    }
  }
  return error instanceof Error ? error.message : "Please check your details and try again.";
}

export default function SignUpScreen() {
  const colors = useColors();
  const router = useRouter();
  const { signUp } = useSignUp();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [verificationSent, setVerificationSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const finalize = async () => {
    const { error: finalizeError } = await signUp.finalize();
    if (finalizeError) throw finalizeError;
    router.replace("/");
  };

  const createAccount = async () => {
    if (!name.trim() || !email.trim() || password.length < 8) {
      setError("Enter your name, email, and a password with at least 8 characters.");
      return;
    }
    if (name.trim().length > 200) {
      setError("Enter a name with no more than 200 characters.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      const { error: signUpError } = await signUp.password(signupPayload(name, email, password));
      if (signUpError) throw signUpError;
      if (signUp.status === "complete") {
        await finalize();
      } else {
        const { error: codeError } = await signUp.verifications.sendEmailCode();
        if (codeError) throw codeError;
        setVerificationSent(true);
      }
    } catch (submitError) {
      setError(getErrorMessage(submitError));
    } finally {
      setBusy(false);
    }
  };

  const verifyEmail = async () => {
    if (!code.trim()) {
      setError("Enter the verification code from your email.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      const { error: verifyError } = await signUp.verifications.verifyEmailCode({ code: code.trim() });
      if (verifyError) throw verifyError;
      if (signUp.status === "complete") {
        await finalize();
      } else {
        setError("Email verified, but the account still needs another step.");
      }
    } catch (verifyError) {
      setError(getErrorMessage(verifyError));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={styles.page}
      keyboardShouldPersistTaps="handled"
    >
      <BrandLogo height={76} style={styles.brandLogo} />
      <Text style={[styles.title, { color: colors.foreground }]}>
        {verificationSent ? "Check your email" : "Create your account"}
      </Text>
      <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
        {verificationSent
          ? `Enter the verification code sent to ${email.trim()}.`
          : "Start with one tenant. Your account data stays separate."}
      </Text>

      <View style={styles.fields}>
        {verificationSent ? (
          <>
            <Text style={[styles.label, { color: colors.foreground }]}>Email verification code</Text>
            <TextInput
              value={code}
              onChangeText={setCode}
              autoCapitalize="none"
              keyboardType="number-pad"
              placeholder="Enter code"
              placeholderTextColor={colors.mutedForeground}
              style={[styles.input, { backgroundColor: colors.card, borderColor: colors.border, color: colors.foreground }]}
            />
          </>
        ) : (
          <>
            <Text style={[styles.label, { color: colors.foreground }]}>Your name</Text>
            <TextInput
              value={name}
              onChangeText={setName}
              autoCapitalize="words"
              placeholder="Full name"
              placeholderTextColor={colors.mutedForeground}
              style={[styles.input, { backgroundColor: colors.card, borderColor: colors.border, color: colors.foreground }]}
            />
            <Text style={[styles.label, { color: colors.foreground }]}>Email</Text>
            <TextInput
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              placeholder="you@example.com"
              placeholderTextColor={colors.mutedForeground}
              style={[styles.input, { backgroundColor: colors.card, borderColor: colors.border, color: colors.foreground }]}
            />
            <Text style={[styles.label, { color: colors.foreground }]}>Password</Text>
            <TextInput
              value={password}
              onChangeText={setPassword}
              autoCapitalize="none"
              autoComplete="new-password"
              secureTextEntry
              placeholder="At least 8 characters"
              placeholderTextColor={colors.mutedForeground}
              style={[styles.input, { backgroundColor: colors.card, borderColor: colors.border, color: colors.foreground }]}
            />
          </>
        )}
      </View>

      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      <Pressable
        accessibilityRole="button"
        onPress={verificationSent ? verifyEmail : createAccount}
        disabled={busy}
        style={[styles.button, { backgroundColor: colors.primary, opacity: busy ? 0.7 : 1 }]}
      >
        {busy ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.buttonText}>{verificationSent ? "Verify and continue" : "Create account"}</Text>
        )}
      </Pressable>
      {verificationSent ? (
        <Pressable
          onPress={async () => {
            setBusy(true);
            setError("");
            try {
              const { error: resendError } = await signUp.verifications.sendEmailCode();
              if (resendError) throw resendError;
            } catch (resendError) {
              setError(getErrorMessage(resendError));
            } finally {
              setBusy(false);
            }
          }}
          style={styles.resend}
        >
          <Text style={[styles.link, { color: colors.primary }]}>Resend code</Text>
        </Pressable>
      ) : null}
      <View style={styles.footer}>
        <Text style={{ color: colors.mutedForeground }}>Already have an account? </Text>
        <Link href="/(auth)/sign-in" asChild>
          <Pressable><Text style={[styles.link, { color: colors.primary }]}>Sign in</Text></Pressable>
        </Link>
      </View>
      <Text style={[styles.securityNote, { color: colors.mutedForeground }]}>
        Use sample documents only. Identity-file cloud storage is not connected yet.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, justifyContent: "center", padding: 26, paddingBottom: 45 },
  brandLogo: { alignSelf: "center", marginBottom: 24 },
  title: { fontSize: 29, fontWeight: "700", letterSpacing: -0.8 },
  subtitle: { fontSize: 14, lineHeight: 20, marginTop: 6, marginBottom: 22 },
  fields: { gap: 8 },
  label: { fontSize: 12, fontWeight: "700", marginTop: 7 },
  input: { height: 50, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, fontSize: 14 },
  error: { color: "#B94235", fontSize: 12, lineHeight: 18, marginTop: 12 },
  button: { minHeight: 50, borderRadius: 15, alignItems: "center", justifyContent: "center", marginTop: 20 },
  buttonText: { color: "#fff", fontSize: 14, fontWeight: "700" },
  resend: { alignSelf: "center", padding: 12, marginTop: 4 },
  footer: { flexDirection: "row", justifyContent: "center", marginTop: 22 },
  link: { fontSize: 13, fontWeight: "700" },
  securityNote: { textAlign: "center", fontSize: 11, lineHeight: 16, marginTop: 25 },
});
