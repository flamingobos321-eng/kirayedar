import { Feather } from '@expo/vector-icons';
import { Link, useRouter } from 'expo-router';
import { useClerk } from '@clerk/expo';
import React from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { BrandLogo } from '@/components/BrandLogo';
import { useGetAccountProfile, useListPlans, useListTenants } from '@workspace/api-client-react';

export default function HomeScreen() {
  const colors = useColors();
  const router = useRouter();
  const { signOut } = useClerk();
  const profileQuery = useGetAccountProfile();
  const tenantsQuery = useListTenants();
  const plansQuery = useListPlans();
  const tenants = tenantsQuery.data?.tenants ?? [];
  const plan = plansQuery.data?.plans.find((item) => item.id === profileQuery.data?.planId);
  const planLimit = profileQuery.data?.planId === "basic" ? profileQuery.data.tenantAllowance ?? 1 : plan?.maxTenants ?? 1;
  const totalRent = tenants.reduce((sum, tenant) => sum + tenant.rent, 0);
  const totalDeposit = tenants.reduce((sum, tenant) => sum + tenant.deposit, 0);

  if (profileQuery.isPending || tenantsQuery.isPending || plansQuery.isPending) {
    return <View style={styles.loading}><ActivityIndicator color={colors.primary} /></View>;
  }
  if (profileQuery.isError || tenantsQuery.isError || plansQuery.isError) {
    return (
      <View style={[styles.loading, { backgroundColor: colors.background, padding: 28 }]}>
        <Feather name="wifi-off" size={26} color={colors.mutedForeground} />
        <Text style={{ color: colors.foreground, fontWeight: '700', marginTop: 12 }}>Could not load your account</Text>
        <Text style={{ color: colors.mutedForeground, textAlign: 'center', marginTop: 6 }}>Check your connection and try again.</Text>
      </View>
    );
  }

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.page}>
      <View style={styles.greeting}>
        <View>
          <Text style={[styles.eyebrow, { color: colors.mutedForeground }]}>YOUR RENTAL OVERVIEW</Text>
          <Text style={[styles.title, { color: colors.foreground }]}>A little more{'\n'}peace of mind.</Text>
        </View>
        <View style={styles.actions}>
          <View style={[styles.brandMark, { backgroundColor: colors.accent }]}>
            <BrandLogo height={32} />
          </View>
          <Pressable
            accessibilityLabel="Sign out"
            accessibilityRole="button"
            onPress={async () => {
              await signOut();
              router.replace('/(auth)/sign-in');
            }}
            style={[styles.signOut, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <Feather name="log-out" size={17} color={colors.foreground} />
          </Pressable>
        </View>
      </View>

      <View style={[styles.planBanner, { backgroundColor: colors.foreground }]}>
        <View style={{ flex: 1 }}>
          <Text style={styles.bannerLabel}>{(plan?.name ?? 'FREE').toUpperCase()} PLAN</Text>
          <Text style={styles.bannerMain}>{tenants.length} of {planLimit} tenant{planLimit === 1 ? '' : 's'}</Text>
          <Text style={styles.bannerHint}>Your rental details, together in one place.</Text>
        </View>
        <Feather name="shield" size={26} color="#E8B99E" />
      </View>

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Pressable testID="home-privacy" accessibilityRole="link" accessibilityLabel="Privacy information" onPress={() => router.push('/privacy')}
          style={[styles.signOut, { flex: 1, flexDirection: 'row', gap: 7, backgroundColor: colors.card, borderColor: colors.border }]}>
          <Feather name="shield" size={15} color={colors.foreground} /><Text style={{ color: colors.foreground, fontWeight: '600', fontSize: 12 }}>Privacy</Text>
        </Pressable>
        <Pressable testID="home-account-deletion" accessibilityRole="link" accessibilityLabel="Account deletion" onPress={() => router.push('/account-deletion')}
          style={[styles.signOut, { flex: 1, flexDirection: 'row', gap: 7, backgroundColor: colors.card, borderColor: colors.border }]}>
          <Feather name="user-x" size={15} color={colors.foreground} /><Text style={{ color: colors.foreground, fontWeight: '600', fontSize: 12 }}>Delete account</Text>
        </Pressable>
      </View>

      <View style={styles.metrics}>
        <View style={[styles.metricCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={[styles.metricIcon, { backgroundColor: '#E8F0EB' }]}><Feather name="users" size={16} color="#39715F" /></View>
          <Text style={[styles.metricNumber, { color: colors.foreground }]}>{tenants.length}</Text>
          <Text style={[styles.metricLabel, { color: colors.mutedForeground }]}>Active tenants</Text>
        </View>
        <View style={[styles.metricCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={[styles.metricIcon, { backgroundColor: '#F7E6DC' }]}><Feather name="trending-up" size={16} color={colors.primary} /></View>
          <Text style={[styles.metricNumber, { color: colors.foreground }]}>₹{totalRent.toLocaleString('en-IN')}</Text>
          <Text style={[styles.metricLabel, { color: colors.mutedForeground }]}>Monthly rent</Text>
        </View>
      </View>

      <View style={[styles.depositRow, { borderColor: colors.border }]}>
        <View>
          <Text style={[styles.metricLabel, { color: colors.mutedForeground }]}>Deposits recorded</Text>
          <Text style={[styles.depositValue, { color: colors.foreground }]}>₹{totalDeposit.toLocaleString('en-IN')}</Text>
        </View>
        <Feather name="lock" size={19} color={colors.mutedForeground} />
      </View>

      <Link href="/manage" asChild>
        <Pressable testID="open-workspace" style={StyleSheet.flatten([styles.depositRow, { borderColor: colors.border }])}>
          <View>
            <Text style={[styles.metricLabel, { color: colors.mutedForeground }]}>Rent ledger, properties, reminders</Text>
            <Text style={[styles.depositValue, { color: colors.foreground }]}>Open workspace</Text>
          </View>
          <Feather name="arrow-right" size={19} color={colors.primary} />
        </Pressable>
      </Link>

      <View style={styles.sectionHeading}>
        <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Recent tenants</Text>
        <Link href="/(tabs)/tenants" asChild><Pressable><Text style={[styles.seeAll, { color: colors.primary }]}>See all</Text></Pressable></Link>
      </View>
      {tenants.length === 0 ? (
        <View style={[styles.emptyCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={[styles.emptyIcon, { backgroundColor: colors.secondary }]}><Feather name="key" size={21} color={colors.foreground} /></View>
          <Text style={[styles.emptyTitle, { color: colors.foreground }]}>Start with your first tenant</Text>
          <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>Save rent, dates, deposits and important documents in one private place.</Text>
          <Link href="/tenant/form" asChild>
            <Pressable style={StyleSheet.flatten([styles.primaryButton, { backgroundColor: colors.primary }])} testID="add-first-tenant">
              <Feather name="plus" size={17} color="#fff" />
              <Text style={styles.primaryButtonText}>Add a tenant</Text>
            </Pressable>
          </Link>
        </View>
      ) : tenants.slice(0, 3).map((tenant) => (
        <Link key={tenant.id} href={{ pathname: '/tenant/[id]', params: { id: tenant.id } }} asChild>
          <Pressable style={StyleSheet.flatten([styles.tenantRow, { backgroundColor: colors.card, borderColor: colors.border }])}>
            <View style={[styles.avatar, { backgroundColor: colors.accent }]}><Text style={[styles.avatarText, { color: colors.primary }]}>{tenant.name.trim().slice(0, 1).toUpperCase()}</Text></View>
            <View style={{ flex: 1 }}><Text style={[styles.tenantName, { color: colors.foreground }]}>{tenant.name}</Text><Text style={[styles.tenantMeta, { color: colors.mutedForeground }]}>₹{tenant.rent.toLocaleString('en-IN')} / month</Text></View>
            <Feather name="chevron-right" size={18} color={colors.mutedForeground} />
          </Pressable>
        </Link>
      ))}

      <View style={styles.localNotice}>
        <Feather name="info" size={14} color={colors.mutedForeground} />
      <Text style={[styles.noticeText, { color: colors.mutedForeground }]}>Rental records sync with your account. Document files stay on this device for now; use sample files only.</Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 110, gap: 18 },
  loading: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  greeting: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 5 },
  eyebrow: { fontSize: 10, letterSpacing: 1.3, fontWeight: '700', marginBottom: 9 },
  title: { fontSize: 30, lineHeight: 35, fontWeight: '700', letterSpacing: -0.8 },
  brandMark: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  actions: { alignItems: 'center', gap: 8 },
  signOut: { width: 39, height: 39, borderRadius: 13, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  planBanner: { borderRadius: 20, padding: 19, flexDirection: 'row', alignItems: 'center' },
  bannerLabel: { color: '#D8A78F', fontSize: 10, letterSpacing: 1.3, fontWeight: '700' },
  bannerMain: { color: '#FFFFFF', fontSize: 21, fontWeight: '700', marginTop: 5 },
  bannerHint: { color: '#D0DAD6', fontSize: 12, marginTop: 4 },
  metrics: { flexDirection: 'row', gap: 12 },
  metricCard: { flex: 1, borderRadius: 18, borderWidth: 1, padding: 15, minHeight: 120, justifyContent: 'space-between' },
  metricIcon: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  metricNumber: { fontSize: 23, fontWeight: '700', letterSpacing: -0.5 },
  metricLabel: { fontSize: 12, fontWeight: '500' },
  depositRow: { borderBottomWidth: 1, paddingBottom: 15, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  depositValue: { fontSize: 20, fontWeight: '700', marginTop: 3 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 1 },
  sectionTitle: { fontSize: 18, fontWeight: '700' },
  seeAll: { fontSize: 13, fontWeight: '600' },
  emptyCard: { padding: 18, borderRadius: 20, borderWidth: 1, alignItems: 'flex-start' },
  emptyIcon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginBottom: 13 },
  emptyTitle: { fontSize: 17, fontWeight: '700' },
  emptyText: { fontSize: 13, lineHeight: 19, marginTop: 6, marginBottom: 17 },
  primaryButton: { minHeight: 48, borderRadius: 14, paddingHorizontal: 16, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  primaryButtonText: { color: '#fff', fontSize: 14, fontWeight: '700' },
  tenantRow: { borderWidth: 1, borderRadius: 16, padding: 13, flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontWeight: '700', fontSize: 17 },
  tenantName: { fontSize: 14, fontWeight: '700' },
  tenantMeta: { fontSize: 12, marginTop: 3 },
  localNotice: { flexDirection: 'row', gap: 7, alignItems: 'flex-start', marginTop: 2 },
  noticeText: { flex: 1, fontSize: 11, lineHeight: 16 },
});
