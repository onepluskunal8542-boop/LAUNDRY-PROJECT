import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { OrderRow } from '@/components/OrderRow';
import { Screen } from '@/components/Screen';
import { StatCard } from '@/components/StatCard';
import { ErrorView, LoadingView } from '@/components/StateViews';
import { colors, fonts, radius, spacing, typography } from '@/constants/theme';
import { DeveloperHome } from '@/components/DeveloperHome';
import { EmployeeHome } from '@/components/EmployeeHome';
import { MonthlyCollectionCard } from '@/components/MonthlyCollectionCard';
import { useAppUpdate } from '@/hooks/useAppUpdate';
import { useSession } from '@/hooks/useSession';
import { getDashboard, getTokenPreview } from '@/services/api';
import { formatINR } from '@/utils/format';
import { asArray } from '@/utils/safe';

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function HomeScreen() {
  const { updateReady, isApplying, applyUpdate } = useAppUpdate();
  const session = useSession();
  const isOwner = session.isOwner;
  // Shop-wide money figures are owner-only; the API refuses this endpoint for employees.
  const dashboard = useQuery({ queryKey: ['dashboard'], queryFn: getDashboard, enabled: isOwner });
  const preview = useQuery({
    queryKey: ['token-preview'],
    queryFn: getTokenPreview,
    enabled: !session.isDeveloper,
  });

  const shopName = session.isDeveloper
    ? 'LaundryDesk Platform'
    : (session.shopName ?? 'Your shop');
  const recent = useMemo(() => asArray<NonNullable<typeof dashboard.data>['recent_orders'][number]>(dashboard.data?.recent_orders), [dashboard.data]);

  return (
    <Screen bottomInset={24}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.shop} numberOfLines={2}>
            {shopName}
          </Text>
          <Text style={styles.greeting}>
            {greeting()},{' '}
            {session.isDeveloper ? (session.displayName ?? 'developer') : session.isEmployee ? (session.displayName ?? 'staff') : 'owner'}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open settings"
          onPress={() => router.push('/(app)/(tabs)/settings')}
          style={styles.avatar}
        >
          <Text style={styles.avatarText}>{shopName.trim().charAt(0).toUpperCase() || 'L'}</Text>
        </Pressable>
      </View>

      {updateReady ? (
        <Card style={styles.updateCard}>
          <Text style={styles.updateText}>An update is ready. Restart to apply it.</Text>
          <Button
            label={isApplying ? 'Restarting…' : 'Restart now'}
            variant="secondary"
            onPress={() => void applyUpdate()}
            disabled={isApplying}
          />
        </Card>
      ) : null}

      {session.isDeveloper ? (
        <DeveloperHome />
      ) : session.isEmployee ? (
        <EmployeeHome displayName={session.displayName} />
      ) : (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Create a new order"
            onPress={() => router.push('/(app)/new-order')}
            style={({ pressed }) => [styles.cta, pressed && styles.ctaPressed]}
          >
            <View style={styles.ctaTop}>
              <Text style={styles.ctaTitle}>New order</Text>
              <View style={styles.ctaPlus}>
                <Text style={styles.ctaPlusGlyph}>+</Text>
              </View>
            </View>
            <Text style={styles.ctaHint}>Next token {preview.data?.token_display ?? '— — — — —'}</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Search orders"
            onPress={() => router.push('/(app)/(tabs)/orders')}
            style={({ pressed }) => [styles.search, pressed && styles.searchPressed]}
          >
            <View style={styles.searchIcon}>
              <View style={styles.searchLens} />
              <View style={styles.searchHandle} />
            </View>
            <Text style={styles.searchPlaceholder}>Search token, name or mobile</Text>
          </Pressable>

          {dashboard.isLoading ? <LoadingView label="Loading today…" /> : null}
          {dashboard.isError ? (
            <ErrorView
              message={dashboard.error instanceof Error ? dashboard.error.message : 'Dashboard could not be loaded.'}
              onRetry={() => void dashboard.refetch()}
            />
          ) : null}

          {dashboard.data ? (
            <>
              <Text style={styles.sectionTitle}>Today</Text>
              <View style={styles.grid}>
                <StatCard label="Orders today" value={String(dashboard.data.orders_today)} />
                <StatCard label="Collected today" value={formatINR(dashboard.data.collected_today)} tone="success" />
                <StatCard
                  label="Pending balance"
                  value={formatINR(dashboard.data.outstanding_balance)}
                  tone={Number(dashboard.data.outstanding_balance) > 0 ? 'warning' : 'neutral'}
                />
                <StatCard label="Open orders" value={String(dashboard.data.open_orders)} />
              </View>
            </>
          ) : null}

          <View style={styles.sectionHeaderSpacer} />
          <MonthlyCollectionCard />

          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Recent orders</Text>
            <Pressable onPress={() => router.push('/(app)/(tabs)/orders')} accessibilityRole="button">
              <Text style={styles.link}>See all</Text>
            </Pressable>
          </View>

          {recent.length === 0 && dashboard.data ? (
            <Card style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>No orders yet</Text>
              <Text style={styles.emptyBody}>
                Tap “New order” to create the first one. Each order gets the next token number.
              </Text>
            </Card>
          ) : (
            recent
              .slice(0, 6)
              .map((order) => (
                <OrderRow
                  key={order.id}
                  order={order}
                  onPress={() => router.push({ pathname: '/(app)/order/[id]', params: { id: order.id } })}
                />
              ))
          )}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.lg },
  headerText: { flex: 1 },
  shop: { ...typography.display, color: colors.text },
  greeting: { ...typography.body, color: colors.textMuted },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontFamily: fonts.bold, fontSize: 18, color: colors.primary },
  updateCard: { marginBottom: spacing.md, gap: spacing.md },
  updateText: { ...typography.body, color: colors.text },
  cta: {
    backgroundColor: colors.primary,
    borderRadius: radius.lg,
    padding: spacing.xl,
    marginBottom: spacing.md,
  },
  ctaPressed: { backgroundColor: colors.primaryDark },
  ctaTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  ctaTitle: { fontFamily: fonts.bold, fontSize: 24, color: colors.white, letterSpacing: -0.4 },
  ctaPlus: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaPlusGlyph: { fontFamily: fonts.bold, fontSize: 24, color: colors.primary, lineHeight: 28 },
  ctaHint: { ...typography.body, color: colors.primarySoft, marginTop: spacing.xs },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 52,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.xl,
  },
  searchPressed: { opacity: 0.85 },
  searchIcon: { width: 18, height: 18, alignItems: 'center', justifyContent: 'center' },
  searchLens: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.textMuted,
  },
  searchHandle: {
    position: 'absolute',
    right: 1,
    bottom: 2,
    width: 6,
    height: 2,
    borderRadius: 1,
    backgroundColor: colors.textMuted,
    transform: [{ rotate: '45deg' }],
  },
  searchPlaceholder: { ...typography.body, color: colors.textMuted },
  sectionTitle: {
    ...typography.label,
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 1.2,
    marginBottom: spacing.md,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.xl,
  },
  link: { ...typography.bodyStrong, color: colors.primary },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  sectionHeaderSpacer: { height: spacing.lg },
  emptyCard: { gap: spacing.xs },
  emptyTitle: { ...typography.subtitle, color: colors.text },
  emptyBody: { ...typography.body, color: colors.textMuted },
});
