import { Feather } from "@expo/vector-icons";
import { useQueryClient } from "@tanstack/react-query";
import {
  getGetAccountProfileQueryKey,
  getGetManagementQueryKey,
  getListTenantsQueryKey,
} from "@workspace/api-client-react";
import { useRouter } from "expo-router";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { KeyboardAwareScrollViewCompat } from "@/components/KeyboardAwareScrollViewCompat";
import { useColors } from "@/hooks/useColors";

export type Colors = ReturnType<typeof useColors>;

export const inr = (value: number) => `₹${Math.round(value).toLocaleString("en-IN")}`;
export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
export const thisMonth = () => today().slice(0, 7);
export const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;
export const isMonth = (v: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
export const parseRupees = (v: string) => Number(v.replace(/[,\s₹]/g, ""));

export function errorText(error: unknown, fallback: string) {
  if (error && typeof error === "object" && "message" in error) {
    const message = String((error as { message: unknown }).message);
    if (message) return message;
  }
  return fallback;
}

export function useInvalidateWorkspace() {
  const queryClient = useQueryClient();
  return async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: getGetManagementQueryKey() }),
      queryClient.invalidateQueries({ queryKey: getListTenantsQueryKey() }),
      queryClient.invalidateQueries({ queryKey: getGetAccountProfileQueryKey() }),
    ]);
  };
}

export function DeleteControl({ label, message, onDelete }: { label: string; message: string; onDelete: () => Promise<void> }) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const colors = useColors();
  return <View style={{ gap: 10 }}>
    {!confirming ? <Button label={label} icon="trash-2" variant="danger" onPress={() => setConfirming(true)} /> : <>
      <Text style={{ color: colors.foreground }}>{message} This cannot be undone.</Text>
      <ErrorLine text={error} />
      <Button label="Confirm delete" icon="trash-2" variant="danger" busy={busy} onPress={async () => {
        setBusy(true); setError("");
        try { await onDelete(); setConfirming(false); }
        catch (e) { setError(errorText(e, "Could not delete. Try again.")); }
        finally { setBusy(false); }
      }} />
      <Button label="Keep record" icon="x" variant="soft" disabled={busy} onPress={() => setConfirming(false)} />
    </>}
  </View>;
}

export function Page({ children, refresh }: { children: React.ReactNode; refresh?: React.ReactElement<React.ComponentProps<typeof RefreshControl>> }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={[styles.page, { paddingBottom: 40 + (Platform.OS === "web" ? 34 : insets.bottom) }]}
      keyboardShouldPersistTaps="handled"
      refreshControl={refresh}
    >
      {children}
    </ScrollView>
  );
}

export function Hero({ eyebrow, title, copy, icon }: { eyebrow: string; title: string; copy?: string; icon: keyof typeof Feather.glyphMap }) {
  const colors = useColors();
  return (
    <View style={[styles.hero, { backgroundColor: colors.foreground }]}>
      <View style={{ flex: 1 }}>
        <Text style={[styles.heroEyebrow, { color: colors.accent }]}>{eyebrow}</Text>
        <Text style={[styles.heroTitle, { color: colors.background }]}>{title}</Text>
        {copy ? <Text style={[styles.heroCopy, { color: colors.secondary }]}>{copy}</Text> : null}
      </View>
      <Feather name={icon} size={24} color={colors.accent} />
    </View>
  );
}

export function Loading() {
  const colors = useColors();
  return (
    <View style={[styles.center, { backgroundColor: colors.background }]}>
      {[0, 1, 2].map((i) => <View key={i} style={[styles.skeleton, { backgroundColor: colors.muted, opacity: 1 - i * 0.25 }]} />)}
      <ActivityIndicator color={colors.primary} />
    </View>
  );
}

export function ErrorState({ onRetry, message }: { onRetry: () => void; message?: string }) {
  const colors = useColors();
  return (
    <View style={[styles.center, { backgroundColor: colors.background }]}>
      <Feather name="cloud-off" size={26} color={colors.mutedForeground} />
      <Text style={[styles.emptyTitle, { color: colors.foreground }]}>{message ?? "Could not load your workspace."}</Text>
      <Button label="Try again" icon="refresh-cw" onPress={onRetry} variant="soft" />
    </View>
  );
}

export function Empty({ icon, title, copy, action }: { icon: keyof typeof Feather.glyphMap; title: string; copy: string; action?: React.ReactNode }) {
  const colors = useColors();
  return (
    <View style={[styles.empty, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={[styles.emptyIcon, { backgroundColor: colors.secondary }]}><Feather name={icon} size={20} color={colors.foreground} /></View>
      <Text style={[styles.emptyTitle, { color: colors.foreground }]}>{title}</Text>
      <Text style={[styles.emptyCopy, { color: colors.mutedForeground }]}>{copy}</Text>
      {action}
    </View>
  );
}

export function Locked({ title, copy }: { title: string; copy: string }) {
  const router = useRouter();
  return (
    <Empty
      icon="lock"
      title={title}
      copy={copy}
      action={<Button label="Compare packages" icon="layers" onPress={() => router.push("/(tabs)/plans")} />}
    />
  );
}

export function Notice({ text, tone = "info" }: { text: string; tone?: "info" | "warn" }) {
  const colors = useColors();
  return (
    <View style={[styles.notice, { backgroundColor: tone === "warn" ? colors.accent : colors.secondary }]}>
      <Feather name={tone === "warn" ? "alert-circle" : "info"} size={15} color={tone === "warn" ? colors.primary : colors.foreground} />
      <Text style={[styles.noticeText, { color: tone === "warn" ? colors.accentForeground : colors.foreground }]}>{text}</Text>
    </View>
  );
}

export function Button({ label, icon, onPress, variant = "primary", busy, disabled, testID }: {
  label: string;
  icon?: keyof typeof Feather.glyphMap;
  onPress: () => void;
  variant?: "primary" | "soft" | "danger";
  busy?: boolean;
  disabled?: boolean;
  testID?: string;
}) {
  const colors = useColors();
  const bg = variant === "primary" ? colors.primary : variant === "danger" ? colors.card : colors.accent;
  const fg = variant === "primary" ? colors.primaryForeground : variant === "danger" ? colors.destructive : colors.primary;
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={busy || disabled}
      style={({ pressed }) => [styles.button, { backgroundColor: bg, borderColor: variant === "danger" ? colors.border : bg, opacity: disabled ? 0.45 : pressed || busy ? 0.75 : 1 }]}
    >
      {busy ? <ActivityIndicator color={fg} /> : <>{icon ? <Feather name={icon} size={15} color={fg} /> : null}<Text style={[styles.buttonText, { color: fg }]}>{label}</Text></>}
    </Pressable>
  );
}

export function Field({ label, value, onChangeText, placeholder, keyboardType, multiline, hint }: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  keyboardType?: "default" | "number-pad" | "phone-pad";
  multiline?: boolean;
  hint?: string;
}) {
  const colors = useColors();
  return (
    <View style={{ gap: 6 }}>
      <Text style={[styles.label, { color: colors.foreground }]}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.mutedForeground}
        keyboardType={keyboardType}
        multiline={multiline}
        autoCapitalize={keyboardType && keyboardType !== "default" ? "none" : "sentences"}
        style={[styles.input, multiline && styles.multiline, { backgroundColor: colors.card, borderColor: colors.border, color: colors.foreground }]}
      />
      {hint ? <Text style={[styles.hint, { color: colors.mutedForeground }]}>{hint}</Text> : null}
    </View>
  );
}

export function Chips<T extends string>({ label, options, value, onChange }: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  const colors = useColors();
  return (
    <View style={{ gap: 6 }}>
      <Text style={[styles.label, { color: colors.foreground }]}>{label}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7 }} keyboardShouldPersistTaps="handled">
        {options.map((o) => {
          const active = o.value === value;
          return (
            <Pressable key={o.value || "none"} onPress={() => onChange(o.value)} style={[styles.chip, { backgroundColor: active ? colors.foreground : colors.card, borderColor: active ? colors.foreground : colors.border }]}>
              <Text style={[styles.chipText, { color: active ? colors.background : colors.foreground }]} numberOfLines={1}>{o.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

export function Editor({ visible, title, onClose, children }: { visible: boolean; title: string; onClose: () => void; children: React.ReactNode }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: Platform.OS === "web" ? 20 : Platform.OS === "android" ? insets.top : 0 }}>
        <View style={[styles.sheetHead, { borderColor: colors.border }]}>
          <Text style={[styles.sheetTitle, { color: colors.foreground }]}>{title}</Text>
          <Pressable accessibilityLabel="Close" onPress={onClose} style={[styles.close, { backgroundColor: colors.muted }]}><Feather name="x" size={17} color={colors.foreground} /></Pressable>
        </View>
        <KeyboardAwareScrollViewCompat contentContainerStyle={[styles.sheetBody, { paddingBottom: 40 + insets.bottom }]} bottomOffset={72} keyboardShouldPersistTaps="handled">
          {children}
        </KeyboardAwareScrollViewCompat>
      </View>
    </Modal>
  );
}

export function Row({ title, sub, amount, tag, onPress, icon }: { title: string; sub?: string; amount?: string; tag?: string; onPress?: () => void; icon: keyof typeof Feather.glyphMap }) {
  const colors = useColors();
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={({ pressed }) => [styles.row, { backgroundColor: colors.card, borderColor: colors.border, opacity: pressed ? 0.8 : 1 }]}>
      <View style={[styles.rowIcon, { backgroundColor: colors.secondary }]}><Feather name={icon} size={16} color={colors.foreground} /></View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.rowTitle, { color: colors.foreground }]} numberOfLines={1}>{title}</Text>
        {sub ? <Text style={[styles.rowSub, { color: colors.mutedForeground }]} numberOfLines={2}>{sub}</Text> : null}
      </View>
      <View style={{ alignItems: "flex-end", gap: 4 }}>
        {amount ? <Text style={[styles.rowAmount, { color: colors.foreground }]}>{amount}</Text> : null}
        {tag ? <Text style={[styles.tag, { color: colors.accentForeground, backgroundColor: colors.accent }]}>{tag}</Text> : null}
      </View>
    </Pressable>
  );
}

export function SectionTitle({ title, right }: { title: string; right?: React.ReactNode }) {
  const colors = useColors();
  return (
    <View style={styles.sectionRow}>
      <Text style={[styles.section, { color: colors.foreground }]}>{title}</Text>
      {right}
    </View>
  );
}

export function ErrorLine({ text }: { text: string }) {
  const colors = useColors();
  return text ? <Text accessibilityRole="alert" style={[styles.error, { color: colors.destructive }]}>{text}</Text> : null;
}

const styles = StyleSheet.create({
  page: { padding: 20, gap: 14 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, padding: 24 },
  skeleton: { width: "86%", height: 58, borderRadius: 15 },
  hero: { borderRadius: 20, padding: 19, flexDirection: "row", gap: 12, alignItems: "flex-start" },
  heroEyebrow: { fontSize: 10, fontWeight: "700", letterSpacing: 1.2 },
  heroTitle: { fontSize: 21, fontWeight: "700", lineHeight: 27, marginTop: 7 },
  heroCopy: { fontSize: 12, lineHeight: 18, marginTop: 6, opacity: 0.85 },
  empty: { borderWidth: 1, borderRadius: 18, padding: 20, alignItems: "center", gap: 9 },
  emptyIcon: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  emptyTitle: { fontSize: 15, fontWeight: "700", textAlign: "center" },
  emptyCopy: { fontSize: 12, lineHeight: 18, textAlign: "center" },
  notice: { borderRadius: 14, padding: 12, flexDirection: "row", gap: 9, alignItems: "flex-start" },
  noticeText: { flex: 1, fontSize: 11.5, lineHeight: 17 },
  button: { minHeight: 46, borderRadius: 14, borderWidth: 1, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  buttonText: { fontSize: 13, fontWeight: "700" },
  label: { fontSize: 12, fontWeight: "600" },
  input: { minHeight: 48, borderRadius: 13, borderWidth: 1, paddingHorizontal: 13, fontSize: 14 },
  multiline: { minHeight: 110, paddingTop: 12, textAlignVertical: "top" },
  hint: { fontSize: 10.5 },
  chip: { borderWidth: 1, borderRadius: 20, paddingHorizontal: 13, height: 36, justifyContent: "center", maxWidth: 220 },
  chipText: { fontSize: 12, fontWeight: "600" },
  sheetHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 18, borderBottomWidth: 1 },
  sheetTitle: { fontSize: 18, fontWeight: "700" },
  close: { width: 34, height: 34, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  sheetBody: { padding: 20, gap: 15 },
  row: { borderWidth: 1, borderRadius: 15, padding: 12, minHeight: 60, flexDirection: "row", alignItems: "center", gap: 11 },
  rowIcon: { width: 36, height: 36, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  rowTitle: { fontSize: 13, fontWeight: "700" },
  rowSub: { fontSize: 11, marginTop: 3, lineHeight: 15 },
  rowAmount: { fontSize: 13, fontWeight: "700" },
  tag: { fontSize: 9, fontWeight: "700", letterSpacing: 0.5, paddingHorizontal: 7, paddingVertical: 3, borderRadius: 8, overflow: "hidden" },
  sectionRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 4 },
  section: { fontSize: 16, fontWeight: "700" },
  error: { fontSize: 12, fontWeight: "600" },
});
