import React, { useState } from "react";
import { Text, View } from "react-native";
import { useGetFinancialRetentionPolicy, useGetFinancialRetentionAudit } from "@workspace/api-client-react";
import { Button, ErrorLine, Notice, errorText } from "./kit";
import { useColors } from "@/hooks/useColors";

export function FinancialRetentionPanel() {
  const colors = useColors();
  const [showAudit, setShowAudit] = useState(false);
  const policy = useGetFinancialRetentionPolicy();
  const audit = useGetFinancialRetentionAudit({ query: { enabled: showAudit } });
  return <View style={{ gap: 12, padding: 16, borderWidth: 1, borderRadius: 20, borderColor: colors.border, backgroundColor: colors.card }}>
    <Text accessibilityRole="header" style={{ color: colors.foreground, fontSize: 20, fontWeight: "700" }}>Financial retention configuration</Text>
    <Notice tone="warn" text="Not activated. All six categories await qualified CA/lawyer approval. Proposed lease periods are not financial retention rules. Accounts with financial records cannot be erased through this review screen." />
    {policy.isLoading ? <Text style={{ color: colors.mutedForeground }}>Loading approval status…</Text> : null}
    {policy.isError ? <><ErrorLine text={errorText(policy.error, "Could not load financial configuration.")} /><Button label="Retry configuration" onPress={() => policy.refetch()} /></> : null}
    {policy.data?.rules.map(rule => <View key={rule.category} style={{ gap: 4 }}>
      <Text style={{ color: colors.foreground, fontWeight: "700" }}>{rule.label} — {rule.ready ? "Configured; activation still blocked" : "Approval pending"}</Text>
      <Text style={{ color: colors.mutedForeground }}>{rule.gaps.join(". ")}</Text>
    </View>)}
    <Text style={{ color: colors.mutedForeground }}>Only app-owner reviewers can access this configuration and restricted case metadata. Full selective archive and deletion remain disabled.</Text>
    <Button label={showAudit ? "Hide financial audit trail" : "Show financial audit trail"} onPress={() => setShowAudit(!showAudit)} />
    {showAudit && audit.isLoading ? <Text style={{ color: colors.mutedForeground }}>Loading audit trail…</Text> : null}
    {showAudit && audit.isError ? <><ErrorLine text={errorText(audit.error, "Could not load the audit trail.")} /><Button label="Retry audit trail" onPress={() => audit.refetch()} /></> : null}
    {showAudit && audit.data ? <>
      <Text style={{ color: colors.foreground }}>Most recent 50 events. Earlier events remain stored; this is not an expiry job.</Text>
      {audit.data.events.map(event => <View key={event.id} style={{ gap: 3 }}>
        <Text selectable style={{ color: colors.foreground }}>{new Date(event.at).toLocaleString("en-IN")} · {event.action}</Text>
        <Text selectable style={{ color: colors.mutedForeground }}>Reviewer: {event.actorId} · Case: {event.requestId ?? "configuration access"}</Text>
      </View>)}
      <Button label="Refresh audit trail" onPress={() => audit.refetch()} />
    </> : null}
  </View>;
}
