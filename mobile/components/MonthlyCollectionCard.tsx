import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { Card } from '@/components/Card';
import { colors, fonts, radius, spacing, typography } from '@/constants/theme';
import { getMonthlyAnalytics } from '@/services/api';
import { formatINR } from '@/utils/format';
import { asArray, asNumber } from '@/utils/safe';

function monthLabel(key: string): string {
  const [year, month] = key.split('-').map((part) => Number(part));
  const date = new Date(year ?? 2000, (month ?? 1) - 1, 1);
  return date.toLocaleString('en-IN', { month: 'short', year: 'numeric' });
}

/**
 * Owner-only money analytics (Part 2B).
 *
 * Figures come from `GET /analytics/monthly`, which sums confirmed payment rows in the
 * business timezone. The endpoint is refused for employees, so this card never renders for
 * them — and would 403 if the app asked anyway.
 */
export function MonthlyCollectionCard() {
  const analytics = useQuery({ queryKey: ['analytics-monthly'], queryFn: () => getMonthlyAnalytics(6), staleTime: 60_000 });
  const history = asArray<NonNullable<typeof analytics.data>['monthly_history'][number]>(analytics.data?.monthly_history);
  const peak = Math.max(1, ...history.map((row) => asNumber(row.collected)));

  if (analytics.isLoading) return null;
  if (analytics.isError || !analytics.data) return null;

  return (
    <Card style={styles.card}>
      <Text style={styles.title}>Collections</Text>
      <View style={styles.row}>
        <View style={styles.half}>
          <Text style={styles.label}>This month</Text>
          <Text style={styles.value}>{formatINR(analytics.data.collected_this_month)}</Text>
        </View>
        <View style={styles.half}>
          <Text style={styles.label}>Last month</Text>
          <Text style={styles.muted}>{formatINR(analytics.data.collected_previous_month)}</Text>
        </View>
      </View>

      <View style={styles.divider} />

      <View style={styles.row}>
        <View style={styles.half}>
          <Text style={styles.label}>Outstanding</Text>
          <Text style={[styles.muted, asNumber(analytics.data.outstanding_balance) > 0 ? styles.warn : null]}>
            {formatINR(analytics.data.outstanding_balance)}
          </Text>
        </View>
        <View style={styles.half}>
          <Text style={styles.label}>Open / closed</Text>
          <Text style={styles.muted}>
            {analytics.data.open_orders} / {analytics.data.closed_orders}
          </Text>
        </View>
      </View>

      {history.length > 0 ? (
        <>
          <Text style={styles.sectionLabel}>Monthly history</Text>
          {history.map((row) => (
            <View key={row.month} style={styles.barRow}>
              <Text style={styles.barLabel}>{monthLabel(row.month)}</Text>
              <View style={styles.barTrack}>
                <View style={[styles.barFill, { width: `${Math.max(4, (asNumber(row.collected) / peak) * 100)}%` }]} />
              </View>
              <Text style={styles.barValue}>{formatINR(row.collected, { decimals: 'never' })}</Text>
            </View>
          ))}
        </>
      ) : (
        <Text style={styles.helper}>No confirmed collections yet.</Text>
      )}
      <Text style={styles.helper}>Only money actually received is counted, not order values.</Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: spacing.md, gap: spacing.sm },
  title: { ...typography.subtitle, color: colors.text },
  row: { flexDirection: 'row', gap: spacing.md },
  half: { flex: 1 },
  label: { ...typography.caption, color: colors.textMuted },
  value: { ...typography.amount, color: colors.success },
  muted: { fontFamily: fonts.semibold, fontSize: 16, color: colors.text },
  warn: { color: colors.warning },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginVertical: spacing.xs },
  sectionLabel: {
    ...typography.label,
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 1.1,
    marginTop: spacing.sm,
  },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm },
  barLabel: { ...typography.caption, color: colors.textMuted, width: 74 },
  barTrack: { flex: 1, height: 8, borderRadius: radius.pill, backgroundColor: colors.background, overflow: 'hidden' },
  barFill: { height: 8, borderRadius: radius.pill, backgroundColor: colors.primary },
  barValue: { fontFamily: fonts.semibold, fontSize: 12.5, color: colors.text, width: 74, textAlign: 'right' },
  helper: { ...typography.caption, color: colors.textMuted },
});
