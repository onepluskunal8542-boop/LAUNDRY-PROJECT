import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { BrandMark } from '@/components/BrandMark';
import { Button } from '@/components/Button';
import { OrderRow } from '@/components/OrderRow';
import { Screen } from '@/components/Screen';
import { ErrorView, LoadingView } from '@/components/StateViews';
import { colors, radius, spacing, typography } from '@/constants/theme';
import { useAppUpdate } from '@/hooks/useAppUpdate';
import { useAuth } from '@/hooks/useAuth';
import { getDashboard, getOrders, getTokenPreview } from '@/services/api';
import { formatINR } from '@/utils/format';

type StatusFilter = 'ALL' | 'OPEN' | 'CLOSED';

export default function HomeScreen() {
  const router = useRouter();
  const { email, signOut } = useAuth();
  const { updateReady, isApplying, applyUpdate } = useAppUpdate();

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<StatusFilter>('ALL');

  const dashboard = useQuery({ queryKey: ['dashboard'], queryFn: getDashboard });
  const preview = useQuery({ queryKey: ['token-preview'], queryFn: getTokenPreview });
  const orders = useQuery({
    queryKey: ['orders', search, filter],
    queryFn: () => getOrders(search, filter === 'ALL' ? undefined : filter),
  });

  const searching = search.trim().length > 0 || filter !== 'ALL';
  const list = useMemo(() => (searching ? orders.data?.items ?? [] : dashboard.data?.recent_orders ?? []), [searching, orders.data, dashboard.data]);

  return (
    <Screen>
      <View style={styles.header}>
        <BrandMark size="small" showTagline={false} />
        <View style={styles.headerActions}>
          <Button label="Settings" variant="ghost" onPress={() => router.push('/(app)/settings')} />
          <Button label="Sign out" variant="secondary" onPress={() => void signOut()} />
        </View>
      </View>

      {updateReady ? (
        <View style={styles.updateBanner}>
          <Text style={styles.updateText}>An update has been downloaded. Restart to apply it.</Text>
          <Button
            label={isApplying ? 'Restarting…' : 'Restart now'}
            variant="secondary"
            onPress={() => void applyUpdate()}
            disabled={isApplying}
          />
        </View>
      ) : null}

      <Pressable
        onPress={() => router.push('/(app)/new-order')}
        style={({ pressed }) => [styles.newOrder, pressed && styles.pressed]}
        accessibilityRole="button"
      >
        <View>
          <Text style={styles.newOrderTitle}>+ New order</Text>
          <Text style={styles.newOrderHint}>
            Next token {preview.data?.token_display ?? '— — — — —'}
          </Text>
        </View>
        <Text style={styles.chevron}>›</Text>
      </Pressable>

      {dashboard.isLoading ? <LoadingView label="Loading dashboard…" /> : null}
      {dashboard.isError ? (
        <ErrorView
          message={dashboard.error instanceof Error ? dashboard.error.message : 'Dashboard could not be loaded.'}
          onRetry={() => void dashboard.refetch()}
        />
      ) : null}

      {dashboard.data ? (
        <View style={styles.statsGrid}>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{dashboard.data.open_orders}</Text>
            <Text style={styles.statLabel}>Open orders</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={[styles.statValue, styles.statDanger]}>{formatINR(dashboard.data.outstanding_balance)}</Text>
            <Text style={styles.statLabel}>Outstanding</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={[styles.statValue, styles.statSuccess]}>{formatINR(dashboard.data.collected_today)}</Text>
            <Text style={styles.statLabel}>Collected today</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{dashboard.data.orders_today}</Text>
            <Text style={styles.statLabel}>Orders today</Text>
          </View>
        </View>
      ) : null}

      <Text style={styles.sectionTitle}>Find an order</Text>
      <TextInput
        style={styles.searchInput}
        value={search}
        onChangeText={setSearch}
        placeholder="Token number, customer name or mobile"
        placeholderTextColor={colors.textMuted}
        keyboardType="default"
        returnKeyType="search"
      />
      <View style={styles.filterRow}>
        {(['ALL', 'OPEN', 'CLOSED'] as const).map((option) => (
          <Pressable
            key={option}
            onPress={() => setFilter(option)}
            style={[styles.filterBtn, filter === option && styles.filterBtnActive]}
            accessibilityRole="button"
          >
            <Text style={[styles.filterText, filter === option && styles.filterTextActive]}>{option}</Text>
          </Pressable>
        ))}
      </View>

      {orders.isFetching && searching ? <Text style={styles.metaText}>Searching…</Text> : null}
      {searching && orders.isError ? (
        <ErrorView
          message={orders.error instanceof Error ? orders.error.message : 'Search failed.'}
          onRetry={() => void orders.refetch()}
        />
      ) : null}

      <Text style={styles.sectionTitle}>{searching ? `Results (${orders.data?.total ?? 0})` : 'Recent orders'}</Text>
      {list.length === 0 ? (
        <Text style={styles.metaText}>
          {searching ? 'No orders match that search.' : 'No orders yet. Create the first one with “New order”.'}
        </Text>
      ) : (
        list.map((order) => (
          <OrderRow key={order.id} order={order} onPress={() => router.push({ pathname: '/(app)/order/[id]', params: { id: order.id } })} />
        ))
      )}

      <Text style={styles.footnote}>Signed in as {email ?? 'owner'} · data is stored in the cloud.</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.lg },
  headerActions: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  updateBanner: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    marginBottom: spacing.md,
    gap: spacing.sm,
  },
  updateText: { ...typography.body, color: colors.text },
  newOrder: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.primary,
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginBottom: spacing.lg,
  },
  pressed: { opacity: 0.85 },
  newOrderTitle: { ...typography.title, color: colors.white },
  newOrderHint: { ...typography.caption, color: colors.primarySoft, marginTop: 2, letterSpacing: 1 },
  chevron: { ...typography.display, color: colors.white },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.lg },
  statCard: {
    flexBasis: '48%',
    flexGrow: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  statValue: { ...typography.title, color: colors.text },
  statDanger: { color: colors.danger },
  statSuccess: { color: colors.success },
  statLabel: { ...typography.caption, color: colors.textMuted },
  sectionTitle: { ...typography.subtitle, color: colors.text, marginTop: spacing.md, marginBottom: spacing.sm },
  searchInput: {
    minHeight: 52,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    color: colors.text,
    ...typography.body,
  },
  filterRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm, marginBottom: spacing.sm },
  filterBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  filterBtnActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  filterText: { ...typography.caption, color: colors.textMuted, fontWeight: '600' },
  filterTextActive: { color: colors.white },
  metaText: { ...typography.caption, color: colors.textMuted, marginBottom: spacing.sm },
  footnote: { ...typography.caption, color: colors.textMuted, textAlign: 'center', marginTop: spacing.lg },
});
