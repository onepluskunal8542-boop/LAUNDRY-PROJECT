import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Card } from '@/components/Card';
import { ErrorView, LoadingView } from '@/components/StateViews';
import { colors, fonts, radius, spacing, typography } from '@/constants/theme';
import { getDevOverview } from '@/services/api';
import { formatINR } from '@/utils/format';
import { asArray, asNumber } from '@/utils/safe';

/**
 * Developer home: every business on the platform, with its money and headcount.
 * Reached only when `GET /me` says role = developer; the API refuses everyone else.
 */
export function DeveloperHome() {
  const overview = useQuery({ queryKey: ['dev-overview'], queryFn: getDevOverview, staleTime: 30_000 });
  const businesses = asArray<NonNullable<typeof overview.data>['businesses'][number]>(overview.data?.businesses);
  const monitoring = overview.data?.monitoring;

  if (overview.isLoading) return <LoadingView label="Loading platform…" />;
  if (overview.isError) {
    return (
      <ErrorView
        message={overview.error instanceof Error ? overview.error.message : 'Platform data could not be loaded.'}
        onRetry={() => void overview.refetch()}
      />
    );
  }

  return (
    <>
      <View style={styles.monitorRow}>
        <Card style={styles.monitorCard}>
          <Text style={styles.monitorValue}>{monitoring?.active_businesses ?? 0}</Text>
          <Text style={styles.monitorLabel}>Businesses</Text>
        </Card>
        <Card style={styles.monitorCard}>
          <Text style={styles.monitorValue}>{(monitoring?.active_owners ?? 0) + (monitoring?.active_employees ?? 0)}</Text>
          <Text style={styles.monitorLabel}>Accounts</Text>
        </Card>
        <Card style={styles.monitorCard}>
          <Text
            style={[styles.monitorValue, asNumber(monitoring?.errors_last_24h ?? 0) > 0 ? styles.monitorWarn : null]}
          >
            {monitoring?.errors_last_24h ?? 0}
          </Text>
          <Text style={styles.monitorLabel}>Errors 24h</Text>
        </Card>
      </View>

      <View style={styles.linksRow}>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/(app)/dev/accounts')}
          style={({ pressed }) => [styles.linkBtn, pressed && styles.pressed]}
        >
          <Text style={styles.linkText}>Accounts</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/(app)/dev/monitoring')}
          style={({ pressed }) => [styles.linkBtn, pressed && styles.pressed]}
        >
          <Text style={styles.linkText}>Monitoring</Text>
        </Pressable>
      </View>

      <Text style={styles.sectionTitle}>Businesses</Text>
      {businesses.map((business) => (
        <Pressable
          key={business.shop_id}
          accessibilityRole="button"
          accessibilityLabel={`Open ${business.name}`}
          onPress={() => router.push({ pathname: '/(app)/dev/shop/[id]', params: { id: business.shop_id } })}
          style={({ pressed }) => [styles.businessCard, pressed && styles.pressed]}
        >
          <View style={styles.businessTop}>
            <Text style={styles.businessName} numberOfLines={1}>
              {business.name}
            </Text>
            <View style={[styles.pill, business.status === 'active' ? styles.pillActive : styles.pillSuspended]}>
              <Text style={[styles.pillText, business.status === 'active' ? styles.pillTextActive : styles.pillTextSuspended]}>
                {business.status.toUpperCase()}
              </Text>
            </View>
          </View>
          <Text style={styles.businessOwner}>{business.owner_email ?? 'no owner account'}</Text>
          <View style={styles.businessStats}>
            <View style={styles.stat}>
              <Text style={styles.statLabel}>Today</Text>
              <Text style={styles.statValue}>{formatINR(business.collected_today)}</Text>
            </View>
            <View style={styles.stat}>
              <Text style={styles.statLabel}>This month</Text>
              <Text style={styles.statValue}>{formatINR(business.collected_this_month)}</Text>
            </View>
            <View style={styles.stat}>
              <Text style={styles.statLabel}>Orders</Text>
              <Text style={styles.statValue}>{business.order_count}</Text>
            </View>
            <View style={styles.stat}>
              <Text style={styles.statLabel}>Staff</Text>
              <Text style={styles.statValue}>{business.employees}</Text>
            </View>
          </View>
        </Pressable>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  monitorRow: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.md },
  monitorCard: { flex: 1, alignItems: 'center', gap: 2 },
  monitorValue: { fontFamily: fonts.bold, fontSize: 22, color: colors.text },
  monitorWarn: { color: colors.warning },
  monitorLabel: { ...typography.caption, color: colors.textMuted },
  linksRow: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.lg },
  linkBtn: {
    flex: 1,
    minHeight: 52,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  linkText: { ...typography.bodyStrong, color: colors.primary },
  pressed: { opacity: 0.85 },
  sectionTitle: {
    ...typography.label,
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 1.2,
    marginBottom: spacing.md,
  },
  businessCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginBottom: spacing.md,
    gap: spacing.xs,
  },
  businessTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  businessName: { ...typography.subtitle, color: colors.text, flex: 1 },
  businessOwner: { ...typography.caption, color: colors.textMuted },
  pill: { borderRadius: radius.pill, paddingHorizontal: spacing.md, paddingVertical: 4 },
  pillActive: { backgroundColor: colors.successSoft },
  pillSuspended: { backgroundColor: colors.dangerSoft },
  pillText: { fontFamily: fonts.bold, fontSize: 10, letterSpacing: 0.8 },
  pillTextActive: { color: colors.success },
  pillTextSuspended: { color: colors.danger },
  businessStats: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.sm },
  stat: { flex: 1 },
  statLabel: { ...typography.caption, color: colors.textMuted },
  statValue: { fontFamily: fonts.semibold, fontSize: 14, color: colors.text },
});
