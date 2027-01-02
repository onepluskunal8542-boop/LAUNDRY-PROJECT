import React, { useEffect, useMemo, useState } from 'react';
import { FlatList, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { OrderRow } from '@/components/OrderRow';
import { Screen } from '@/components/Screen';
import { SegmentedControl } from '@/components/SegmentedControl';
import { EmptyView, ErrorView, LoadingView } from '@/components/StateViews';
import { colors, radius, spacing, typography } from '@/constants/theme';
import { Card } from '@/components/Card';
import { useSession } from '@/hooks/useSession';
import { getOrders } from '@/services/api';
import { asArray } from '@/utils/safe';

type StatusFilter = 'ALL' | 'OPEN' | 'CLOSED';
const FILTERS = [
  { value: 'ALL', label: 'All' },
  { value: 'OPEN', label: 'Open' },
  { value: 'CLOSED', label: 'Closed' },
] as const;

export default function OrdersScreen() {
  const session = useSession();
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [filter, setFilter] = useState<StatusFilter>('ALL');

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const orders = useQuery({
    queryKey: ['orders', debounced, filter],
    queryFn: () => getOrders(debounced, filter === 'ALL' ? undefined : filter),
    // A developer has no shop of their own: orders are inspected per business from Home.
    enabled: !session.isDeveloper,
  });

  const items = useMemo(() => asArray<NonNullable<typeof orders.data>['items'][number]>(orders.data?.items), [orders.data]);
  const total = orders.data?.total ?? 0;

  if (session.isDeveloper) {
    return (
      <Screen>
        <Text style={styles.title}>Orders</Text>
        <Card>
          <Text style={styles.developerNote}>
            Orders belong to a business. Open a business from Home to inspect its orders, members and collections.
          </Text>
        </Card>
      </Screen>
    );
  }

  return (
    <Screen scroll={false}>
      <Text style={styles.title}>Orders</Text>
      <Text style={styles.subtitle}>Search by token number, customer name or mobile.</Text>

      <TextInput
        style={styles.search}
        value={search}
        onChangeText={setSearch}
        placeholder="e.g. 00012, Ramesh, 98765 43210"
        placeholderTextColor={colors.textMuted}
        keyboardType="default"
        returnKeyType="search"
        autoCapitalize="none"
        autoCorrect={false}
      />
      <SegmentedControl label="Status" options={FILTERS} value={filter} onChange={setFilter} />

      {orders.isLoading ? <LoadingView label="Loading orders…" /> : null}
      {orders.isError ? (
        <ErrorView
          message={orders.error instanceof Error ? orders.error.message : 'Orders could not be loaded.'}
          onRetry={() => void orders.refetch()}
        />
      ) : null}

      {orders.data ? (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.list}
          onRefresh={() => void orders.refetch()}
          refreshing={orders.isFetching && !orders.isLoading}
          ListHeaderComponent={
            <Text style={styles.count}>
              {total} {total === 1 ? 'order' : 'orders'}
              {debounced ? ` matching “${debounced}”` : ''}
            </Text>
          }
          ListEmptyComponent={
            <EmptyView
              title={debounced || filter !== 'ALL' ? 'No matching orders' : 'No orders yet'}
              message={
                debounced || filter !== 'ALL'
                  ? 'Try a different token, name or mobile number.'
                  : 'Create your first order from the Home screen.'
              }
            />
          }
          renderItem={({ item }) => (
            <OrderRow
              order={item}
              onPress={() => router.push({ pathname: '/(app)/order/[id]', params: { id: item.id } })}
            />
          )}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  developerNote: { ...typography.body, color: colors.textMuted },
  title: { ...typography.display, color: colors.text },
  subtitle: { ...typography.body, color: colors.textMuted, marginBottom: spacing.lg },
  search: {
    minHeight: 52,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    color: colors.charcoal,
    fontSize: 16,
    marginBottom: spacing.md,
  },
  list: { paddingBottom: spacing.xxxl },
  count: { ...typography.caption, color: colors.textMuted, marginBottom: spacing.sm },
});
