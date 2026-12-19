import { Feather } from '@expo/vector-icons';
import { Link } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { useGetAccountProfile, useListPlans, useListTenants } from '@workspace/api-client-react';

export default function TenantsScreen() {
  const colors = useColors();
  const profileQuery = useGetAccountProfile();
  const tenantsQuery = useListTenants();
  const plansQuery = useListPlans();
  const tenants = tenantsQuery.data?.tenants ?? [];
  const plan = plansQuery.data?.plans.find((item) => item.id === profileQuery.data?.planId);
  const limit = profileQuery.data?.planId === "basic" ? profileQuery.data.tenantAllowance ?? 1 : plan?.maxTenants ?? 1;
  const canAdd = profileQuery.data?.subscriptionStatus === 'active' && tenants.length < limit;
  const [search, setSearch] = useState('');
  const filtered = useMemo(() => tenants.filter((tenant) =>
    `${tenant.name} ${tenant.phone}`.toLowerCase().includes(search.toLowerCase().trim())
  ), [tenants, search]);

  if (profileQuery.isPending || tenantsQuery.isPending || plansQuery.isPending) {
    return <View style={[styles.loading, { backgroundColor: colors.background }]}><ActivityIndicator color={colors.primary} /></View>;
  }

  if (profileQuery.isError || tenantsQuery.isError || plansQuery.isError) {
    return <View style={[styles.loading, { backgroundColor: colors.background, padding: 24 }]}><Text style={{ color: colors.foreground, textAlign: 'center' }}>Could not load tenant records. Check your connection and try again.</Text></View>;
  }

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.page}>
      <View style={styles.headingRow}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.eyebrow, { color: colors.mutedForeground }]}>YOUR PEOPLE & PLACES</Text>
          <Text style={[styles.heading, { color: colors.foreground }]}>Tenants</Text>
          <Text style={[styles.subheading, { color: colors.mutedForeground }]}>{tenants.length} of {limit} spaces used</Text>
        </View>
        <Link href={canAdd ? '/tenant/form' : '/(tabs)/plans'} asChild>
          <Pressable accessibilityLabel={canAdd ? 'Add tenant' : 'View packages'} testID="add-tenant" style={StyleSheet.flatten([styles.addButton, { backgroundColor: colors.primary }])}>
            <Feather name="plus" size={19} color="#fff" />
          </Pressable>
        </Link>
      </View>
      <View style={[styles.search, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Feather name="search" size={17} color={colors.mutedForeground} />
        <TextInput value={search} onChangeText={setSearch} placeholder="Search by name or phone" placeholderTextColor={colors.mutedForeground} style={[styles.searchInput, { color: colors.foreground }]} />
        {search.length > 0 && <Pressable onPress={() => setSearch('')}><Feather name="x-circle" size={17} color={colors.mutedForeground} /></Pressable>}
      </View>
      {filtered.length === 0 ? (
        <View style={[styles.empty, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={[styles.emptyIcon, { backgroundColor: colors.secondary }]}><Feather name={tenants.length ? 'search' : 'users'} size={22} color={colors.foreground} /></View>
          <Text style={[styles.emptyTitle, { color: colors.foreground }]}>{tenants.length ? 'No matching tenants' : 'No tenants added yet'}</Text>
          <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>{tenants.length ? 'Try a different name or phone number.' : 'Add a tenant to keep their rental details close at hand.'}</Text>
          {!tenants.length && <Link href={canAdd ? '/tenant/form' : '/(tabs)/plans'} asChild><Pressable style={StyleSheet.flatten([styles.addWide, { backgroundColor: colors.primary }])}><Text style={styles.addWideText}>{canAdd ? 'Add your first tenant' : 'View packages'}</Text></Pressable></Link>}
        </View>
      ) : (
        <View style={styles.list}>
          {filtered.map((tenant) => (
            <Link key={tenant.id} href={{ pathname: '/tenant/[id]', params: { id: tenant.id } }} asChild>
              <Pressable style={StyleSheet.flatten([styles.row, { backgroundColor: colors.card, borderColor: colors.border }])} testID={`tenant-${tenant.id}`}>
                <View style={[styles.avatar, { backgroundColor: colors.accent }]}><Text style={[styles.avatarText, { color: colors.primary }]}>{tenant.name.trim().slice(0, 1).toUpperCase()}</Text></View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.name, { color: colors.foreground }]}>{tenant.name}</Text>
                  <Text style={[styles.phone, { color: colors.mutedForeground }]}>{tenant.phone || 'No phone added'}</Text>
                  <Text style={[styles.rent, { color: colors.foreground }]}>₹{tenant.rent.toLocaleString('en-IN')} <Text style={[styles.month, { color: colors.mutedForeground }]}>/ month</Text></Text>
                </View>
                <View style={styles.right}>
                  <Text style={[styles.docCount, { color: colors.mutedForeground }]}>{tenant.documents.length} docs</Text>
                  <Feather name="chevron-right" size={18} color={colors.mutedForeground} />
                </View>
              </Pressable>
            </Link>
          ))}
        </View>
      )}
      <Text style={[styles.privacy, { color: colors.mutedForeground }]}>Tenant records sync privately with your account. Uploaded documents use secure, temporary links; files marked Local only stay on this device. Upload only documents you have permission to store.</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingBottom: 110, gap: 17 },
  loading: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  headingRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 2 },
  eyebrow: { fontSize: 10, letterSpacing: 1.2, fontWeight: '700' },
  heading: { fontSize: 29, fontWeight: '700', letterSpacing: -0.6, marginTop: 4 },
  subheading: { fontSize: 13, marginTop: 4 },
  addButton: { width: 46, height: 46, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  search: { height: 48, borderRadius: 14, borderWidth: 1, paddingHorizontal: 13, flexDirection: 'row', gap: 9, alignItems: 'center' },
  searchInput: { flex: 1, fontSize: 14 },
  empty: { borderWidth: 1, borderRadius: 20, padding: 20, alignItems: 'flex-start', marginTop: 4 },
  emptyIcon: { width: 44, height: 44, borderRadius: 15, alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  emptyTitle: { fontSize: 17, fontWeight: '700' },
  emptyText: { fontSize: 13, lineHeight: 19, marginTop: 6, marginBottom: 16 },
  addWide: { minHeight: 46, borderRadius: 14, paddingHorizontal: 15, justifyContent: 'center' },
  addWideText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  list: { gap: 11 },
  row: { minHeight: 98, borderRadius: 18, borderWidth: 1, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 46, height: 46, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 18, fontWeight: '700' },
  name: { fontSize: 15, fontWeight: '700' },
  phone: { fontSize: 12, marginTop: 3 },
  rent: { fontSize: 13, fontWeight: '700', marginTop: 7 },
  month: { fontWeight: '400' },
  right: { alignItems: 'flex-end', justifyContent: 'space-between', alignSelf: 'stretch' },
  docCount: { fontSize: 11 },
  privacy: { fontSize: 11, lineHeight: 16, marginTop: 1 },
});
