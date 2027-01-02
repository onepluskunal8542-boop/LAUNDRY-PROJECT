import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { PageHeader } from '@/components/PageHeader';
import { Screen } from '@/components/Screen';
import { Banner, ErrorView, LoadingView } from '@/components/StateViews';
import { colors, fonts, spacing, typography } from '@/constants/theme';
import { getDevBusiness, setDevBusinessStatus } from '@/services/api';
import { formatINR } from '@/utils/format';
import { asArray } from '@/utils/safe';

/** Developer → one business: money, members, recent orders and the suspend switch. */
export default function DevShopScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const shopId = String(id);

  const [banner, setBanner] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);
  const [confirmStatus, setConfirmStatus] = useState<'active' | 'suspended' | null>(null);

  const detail = useQuery({ queryKey: ['dev-shop', shopId], queryFn: () => getDevBusiness(shopId), enabled: Boolean(id) });
  const members = asArray<NonNullable<typeof detail.data>['members'][number]>(detail.data?.members);
  const orders = asArray<NonNullable<typeof detail.data>['recent_orders'][number]>(detail.data?.recent_orders);

  const statusMutation = useMutation({
    mutationFn: (status: 'active' | 'suspended') => setDevBusinessStatus(shopId, status),
    onSuccess: (_result, status) => {
      setConfirmStatus(null);
      setBanner({
        tone: 'success',
        message: status === 'suspended' ? 'Business suspended. Its accounts are blocked immediately.' : 'Business reactivated.',
      });
      void queryClient.invalidateQueries({ queryKey: ['dev-shop', shopId] });
      void queryClient.invalidateQueries({ queryKey: ['dev-overview'] });
    },
    onError: (error: Error) => {
      setConfirmStatus(null);
      setBanner({ tone: 'error', message: error.message });
    },
  });

  if (detail.isLoading) {
    return (
      <Screen>
        <LoadingView label="Loading business…" />
      </Screen>
    );
  }

  if (detail.isError || !detail.data) {
    return (
      <Screen>
        <PageHeader title="Business" onBack={() => router.back()} />
        <ErrorView
          message={detail.error instanceof Error ? detail.error.message : 'Business could not be loaded.'}
          onRetry={() => void detail.refetch()}
        />
      </Screen>
    );
  }

  const business = detail.data;
  const suspended = business.status === 'suspended';

  return (
    <Screen>
      <PageHeader title={business.name} subtitle={business.owner_email ?? 'no owner account'} onBack={() => router.back()} />

      {banner ? <Banner tone={banner.tone} message={banner.message} onDismiss={() => setBanner(null)} /> : null}

      <Card style={styles.card}>
        <View style={styles.row}>
          <Text style={styles.label}>Status</Text>
          <Text style={[styles.value, suspended ? styles.danger : styles.success]}>{business.status.toUpperCase()}</Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.label}>Collected today</Text>
          <Text style={styles.value}>{formatINR(business.collected_today)}</Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.label}>Collected this month</Text>
          <Text style={styles.value}>{formatINR(business.collected_this_month)}</Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.label}>Collected all time</Text>
          <Text style={styles.value}>{formatINR(business.collected_total)}</Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.label}>Orders (open / total)</Text>
          <Text style={styles.value}>
            {business.open_orders} / {business.order_count}
          </Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.label}>Order value</Text>
          <Text style={styles.value}>{formatINR(business.order_value)}</Text>
        </View>
        <Text style={styles.helper}>
          {business.slug} · {business.timezone} · provisioned {business.created_at.slice(0, 10)}
        </Text>
        <Button
          label={suspended ? 'Reactivate business' : 'Suspend business'}
          variant={suspended ? 'primary' : 'danger'}
          onPress={() => setConfirmStatus(suspended ? 'active' : 'suspended')}
          style={styles.spaced}
        />
      </Card>

      <Text style={styles.sectionTitle}>Accounts ({members.length})</Text>
      {members.map((member) => (
        <Card key={member.user_id} style={styles.card}>
          <Text style={styles.memberEmail} numberOfLines={1}>
            {member.email ?? member.user_id.slice(0, 8)}
          </Text>
          <Text style={styles.helper}>
            {member.role} · {member.status}
            {member.display_name ? ` · ${member.display_name}` : ''}
          </Text>
          <Text style={styles.helper}>
            Last sign-in {member.last_sign_in_at ? member.last_sign_in_at.slice(0, 16).replace('T', ' ') : 'never'}
          </Text>
        </Card>
      ))}

      <Text style={styles.sectionTitle}>Recent orders</Text>
      {orders.length === 0 ? (
        <Card style={styles.card}>
          <Text style={styles.helper}>No orders yet.</Text>
        </Card>
      ) : (
        orders.map((order) => (
          <Card key={`${order.token_display}-${order.received_at}`} style={styles.card}>
            <View style={styles.row}>
              <Text style={styles.memberEmail}>
                #{order.token_display} · {order.customer_name}
              </Text>
              <Text style={styles.value}>{formatINR(order.estimated_total)}</Text>
            </View>
            <Text style={styles.helper}>
              {order.status} · {order.received_at.slice(0, 10)}
            </Text>
          </Card>
        ))
      )}

      <ConfirmDialog
        visible={Boolean(confirmStatus)}
        title={confirmStatus === 'suspended' ? 'Suspend this business?' : 'Reactivate this business?'}
        message={
          confirmStatus === 'suspended'
            ? 'Every owner and employee of this business is blocked on their next request. No data is deleted and nothing is lost.'
            : 'The owner and staff can sign in and work again.'
        }
        confirmLabel={confirmStatus === 'suspended' ? 'Suspend' : 'Reactivate'}
        tone={confirmStatus === 'suspended' ? 'danger' : 'primary'}
        busy={statusMutation.isPending}
        onCancel={() => setConfirmStatus(null)}
        onConfirm={() => confirmStatus && statusMutation.mutate(confirmStatus)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: spacing.md, gap: spacing.xs },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.md },
  label: { ...typography.caption, color: colors.textMuted },
  value: { fontFamily: fonts.semibold, fontSize: 15, color: colors.text },
  success: { color: colors.success },
  danger: { color: colors.danger },
  helper: { ...typography.caption, color: colors.textMuted },
  memberEmail: { fontFamily: fonts.semibold, fontSize: 14, color: colors.text },
  sectionTitle: {
    ...typography.label,
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 1.2,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
  spaced: { marginTop: spacing.sm },
});
