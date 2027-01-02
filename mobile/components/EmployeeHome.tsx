import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Card } from '@/components/Card';
import { OrderRow } from '@/components/OrderRow';
import { StatCard } from '@/components/StatCard';
import { ErrorView, LoadingView } from '@/components/StateViews';
import { colors, fonts, radius, spacing, typography } from '@/constants/theme';
import { getOrders, getTokenPreview } from '@/services/api';
import { asArray } from '@/utils/safe';

/**
 * Employee home (Part 3A of the brief).
 *
 * Deliberately contains **no money aggregates**: no today's collection, no month total, no
 * revenue. The API refuses those endpoints for this role; the screen simply never asks.
 * Order-level balances (what a staff member needs at the counter) are still visible on the
 * order and payment screens.
 */
export function EmployeeHome({ displayName }: { displayName?: string | null }) {
  const openOrders = useQuery({ queryKey: ['orders', 'employee-open'], queryFn: () => getOrders(undefined, 'OPEN') });
  const recent = useQuery({ queryKey: ['orders', 'employee-recent'], queryFn: () => getOrders() });
  const preview = useQuery({ queryKey: ['token-preview'], queryFn: getTokenPreview });

  const open = asArray<NonNullable<typeof openOrders.data>['items'][number]>(openOrders.data?.items);
  const latest = asArray<NonNullable<typeof recent.data>['items'][number]>(recent.data?.items);

  return (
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
        accessibilityLabel="Search by token, name or mobile"
        onPress={() => router.push('/(app)/(tabs)/orders')}
        style={({ pressed }) => [styles.search, pressed && styles.pressed]}
      >
        <View style={styles.searchIcon}>
          <View style={styles.searchLens} />
          <View style={styles.searchHandle} />
        </View>
        <Text style={styles.searchPlaceholder}>Search token, name or mobile</Text>
      </Pressable>

      {openOrders.isLoading ? <LoadingView label="Loading today…" /> : null}
      {openOrders.isError ? (
        <ErrorView
          message={openOrders.error instanceof Error ? openOrders.error.message : 'Orders could not be loaded.'}
          onRetry={() => void openOrders.refetch()}
        />
      ) : null}

      {openOrders.data ? (
        <>
          <Text style={styles.sectionTitle}>Your counter</Text>
          <View style={styles.grid}>
            <StatCard label="Open orders" value={String(openOrders.data.total)} tone="warning" />
            <StatCard label="Recent orders" value={String(recent.data?.total ?? latest.length)} />
          </View>
        </>
      ) : null}

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Open orders</Text>
        <Pressable onPress={() => router.push('/(app)/(tabs)/orders')} accessibilityRole="button">
          <Text style={styles.link}>See all</Text>
        </Pressable>
      </View>

      {open.length === 0 && openOrders.data ? (
        <Card style={styles.emptyCard}>
          <Text style={styles.emptyTitle}>Nothing pending</Text>
          <Text style={styles.emptyBody}>
            {displayName ? `${displayName}, tap “New order” to take the next order.` : 'Tap “New order” to take the next order.'}
          </Text>
        </Card>
      ) : (
        open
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
  );
}

const styles = StyleSheet.create({
  cta: { backgroundColor: colors.primary, borderRadius: radius.lg, padding: spacing.xl, marginBottom: spacing.md },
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
  pressed: { opacity: 0.85 },
  searchIcon: { width: 18, height: 18, alignItems: 'center', justifyContent: 'center' },
  searchLens: { width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: colors.textMuted },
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
  emptyCard: { gap: spacing.xs },
  emptyTitle: { ...typography.subtitle, color: colors.text },
  emptyBody: { ...typography.body, color: colors.textMuted },
});
