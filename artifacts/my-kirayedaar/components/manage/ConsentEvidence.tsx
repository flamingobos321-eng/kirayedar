import { Feather } from "@expo/vector-icons";
import type { DocumentConsentInput, DocumentConsentInputMethod } from "@workspace/api-client-react";
import React from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useColors } from "@/hooks/useColors";
import { isDate } from "@/components/manage/kit";

export type ConsentDraft = {
  informed: boolean;
  necessary: boolean;
  alternativesExplained: boolean;
  method: DocumentConsentInputMethod | null;
  validUntil: string;
};

export const emptyConsentDraft = (): ConsentDraft => ({ informed: false, necessary: false, alternativesExplained: false, method: null, validUntil: "" });

/** Returns a complete payload, or a message explaining what is still missing. Never fills anything in. */
export function toConsentInput(draft: ConsentDraft | undefined): DocumentConsentInput | string {
  if (!draft) return "Record consent evidence for this document first.";
  if (!draft.informed || !draft.necessary || !draft.alternativesExplained) return "Confirm all three statements for this document.";
  if (!draft.method) return "Choose how the tenant confirmed.";
  const validUntil = draft.validUntil.trim();
  if (validUntil) {
    if (!isDate(validUntil)) return "Valid until must be a real date in YYYY-MM-DD.";
    if (validUntil < new Date().toISOString().slice(0, 10)) return "Valid until cannot be in the past.";
  }
  return { informed: true, necessary: true, alternativesExplained: true, method: draft.method, ...(validUntil ? { validUntil } : {}) };
}

const METHODS: { value: DocumentConsentInputMethod; label: string }[] = [
  { value: "written_confirmation", label: "Written" },
  { value: "verbal_confirmation", label: "Verbal" },
  { value: "digital_confirmation", label: "Digital" },
];

export const methodLabel = (m?: string | null) => METHODS.find(x => x.value === m)?.label ?? "Not recorded";

export function ConsentNotice({ compact }: { compact?: boolean }) {
  const colors = useColors();
  return (
    <View style={[styles.notice, { backgroundColor: colors.secondary, borderColor: colors.border }]}>
      <Text style={[styles.noticeHead, { color: colors.foreground }]}>What you tell the tenant</Text>
      <Text style={[styles.noticeText, { color: colors.mutedForeground }]}>
        This copy is kept only to manage this tenancy. Sharing Aadhaar is voluntary: they may give another ID or show the original in person instead.
        {compact ? "" : " They can withdraw at any time or ask questions at support@mykiraydar.com."}
      </Text>
      <Text style={[styles.noticeText, { color: colors.mutedForeground, fontStyle: "italic" }]}>
        You are recording what you report. This is not the tenant's signature and the app does not verify it.
      </Text>
    </View>
  );
}

export function ConsentPanel({ kind, draft, onChange, testPrefix }: { kind: string; draft: ConsentDraft; onChange: (d: ConsentDraft) => void; testPrefix: string }) {
  const colors = useColors();
  const set = (patch: Partial<ConsentDraft>) => onChange({ ...draft, ...patch });
  const checks: [keyof Pick<ConsentDraft, "informed" | "necessary" | "alternativesExplained">, string][] = [
    ["informed", `I explained why the ${kind} copy is needed and how it is stored.`],
    ["necessary", "This document is necessary for this tenancy."],
    ["alternativesExplained", "I explained that Aadhaar is optional and other ID or in-person checks are accepted."],
  ];
  return (
    <View style={[styles.panel, { backgroundColor: colors.card, borderColor: colors.primary }]}>
      <Text style={[styles.eyebrow, { color: colors.primary }]}>CONSENT EVIDENCE · {kind.toUpperCase()}</Text>
      <ConsentNotice />
      {checks.map(([key, label]) => {
        const on = draft[key];
        return (
          <Pressable key={key} testID={`${testPrefix}-${key}`} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => set({ [key]: !on })} style={styles.check}>
            <View style={[styles.box, { borderColor: on ? colors.primary : colors.border, backgroundColor: on ? colors.primary : "transparent" }]}>
              {on ? <Feather name="check" size={13} color={colors.primaryForeground} /> : null}
            </View>
            <Text style={[styles.checkText, { color: colors.foreground }]}>{label}</Text>
          </Pressable>
        );
      })}
      <Text style={[styles.label, { color: colors.foreground }]}>How the tenant confirmed</Text>
      <View style={styles.methods}>
        {METHODS.map(m => {
          const on = draft.method === m.value;
          return (
            <Pressable key={m.value} testID={`${testPrefix}-method-${m.value}`} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => set({ method: m.value })}
              style={[styles.method, { backgroundColor: on ? colors.foreground : colors.background, borderColor: on ? colors.foreground : colors.border }]}>
              <Text style={{ color: on ? colors.background : colors.foreground, fontSize: 12, fontWeight: "600" }}>{m.label}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={[styles.label, { color: colors.foreground }]}>Valid until (optional)</Text>
      <TextInput testID={`${testPrefix}-valid-until`} value={draft.validUntil} onChangeText={v => set({ validUntil: v })} placeholder="YYYY-MM-DD" placeholderTextColor={colors.mutedForeground} autoCapitalize="none"
        style={[styles.input, { backgroundColor: colors.background, borderColor: colors.border, color: colors.foreground }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { borderWidth: 1.5, borderRadius: 16, padding: 13, gap: 10 },
  eyebrow: { fontSize: 10, fontWeight: "700", letterSpacing: 1 },
  notice: { borderWidth: 1, borderRadius: 12, padding: 11, gap: 5 },
  noticeHead: { fontSize: 12, fontWeight: "700" },
  noticeText: { fontSize: 11, lineHeight: 16 },
  check: { flexDirection: "row", gap: 10, alignItems: "flex-start", paddingVertical: 3 },
  box: { width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, alignItems: "center", justifyContent: "center", marginTop: 1 },
  checkText: { flex: 1, fontSize: 12, lineHeight: 18 },
  label: { fontSize: 12, fontWeight: "600" },
  methods: { flexDirection: "row", gap: 7 },
  method: { flex: 1, height: 36, borderRadius: 11, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  input: { height: 44, borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, fontSize: 13 },
});
