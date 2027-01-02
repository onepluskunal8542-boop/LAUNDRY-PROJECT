import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Card } from '@/components/Card';
import { PageHeader } from '@/components/PageHeader';
import { Screen } from '@/components/Screen';
import { LoadingView } from '@/components/StateViews';
import { colors, fonts, radius, spacing, typography } from '@/constants/theme';
import { getDevAudit, getDevMonitoring } from '@/services/api';
import { asArray } from '@/utils/safe';

/** Developer → Monitoring: error counts, failed requests and the platform audit trail. */
export default function DevMonitoringScreen() {
  const router = useRouter();
  const monitoring = useQuery({ queryKey: ['dev-monitoring'], queryFn: getDevMonitoring, staleTime: 30_000 });
  const audit = useQuery({ queryKey: ['dev-audit'], queryFn: () => getDevAudit(25), staleTime: 30_000 });

  const errors = asArray<NonNullable<typeof monitoring.data>['recent_errors'][number]>(monitoring.data?.recent_errors);
  const entries = asArray<NonNullable<typeof audit.data>['items'][number]>(audit.data?.items);

  return (
    <Screen>
      <PageHeader title="Monitoring" subtitle="Failures and developer actions" onBack={() => router.back()} />

      {monitoring.isLoading ? <LoadingView label="Loading monitoring…" /> : null}

      {monitoring.data ? (
        <View style={styles.grid}>
          <Card style={styles.stat}>
            <Text style={styles.statValue}>{monitoring.data.errors_last_24h}</Text>
            <Text style={styles.statLabel}>Errors 24h</Text>
          </Card>
          <Card style={styles.stat}>
            <Text style={styles.statValue}>{monitoring.data.errors_last_7d}</Text>
            <Text style={styles.statLabel}>Errors 7d</Text>
          </Card>
          <Card style={styles.stat}>
            <Text style={styles.statValue}>{monitoring.data.auth_failures_last_24h}</Text>
            <Text style={styles.statLabel}>Auth failures</Text>
          </Card>
          <Card style={styles.stat}>
            <Text style={styles.statValue}>{monitoring.data.payment_failures_last_24h}</Text>
            <Text style={styles.statLabel}>Payment failures</Text>
          </Card>
          <Card style={styles.stat}>
            <Text style={styles.statValue}>{monitoring.data.active_businesses}</Text>
            <Text style={styles.statLabel}>Active businesses</Text>
          </Card>
          <Card style={styles.stat}>
            <Text style={styles.statValue}>{monitoring.data.suspended_accounts}</Text>
            <Text style={styles.statLabel}>Suspended accounts</Text>
          </Card>
        </View>
      ) : null}

      <Text style={styles.sectionTitle}>Recent failed requests</Text>
      {errors.length === 0 ? (
        <Card style={styles.card}>
          <Text style={styles.helper}>No failures recorded. Failures appear here within a second of happening.</Text>
        </Card>
      ) : (
        errors.map((error, index) => (
          <Card key={`${error.request_id ?? 'err'}-${index}`} style={styles.card}>
            <Text style={styles.errorTitle} numberOfLines={1}>
              {error.status_code ?? '—'} {error.code ?? ''} · {error.path ?? ''}
            </Text>
            <Text style={styles.helper} numberOfLines={2}>
              {error.message ?? 'No message'}
            </Text>
            <Text style={styles.mono}>
              {error.method} · {error.created_at}
            </Text>
          </Card>
        ))
      )}

      <Text style={styles.sectionTitle}>Developer audit trail</Text>
      {entries.length === 0 ? (
        <Card style={styles.card}>
          <Text style={styles.helper}>No developer actions yet.</Text>
        </Card>
      ) : (
        entries.map((entry) => (
          <Card key={entry.id} style={styles.card}>
            <Text style={styles.errorTitle}>{entry.action}</Text>
            <Text style={styles.helper} numberOfLines={1}>
              {entry.shop_name ?? 'platform'} · {entry.developer ?? 'developer'}
            </Text>
            <Text style={styles.mono}>{JSON.stringify(entry.meta)}</Text>
          </Card>
        ))
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  stat: { width: '47%', alignItems: 'center', gap: 2 },
  statValue: { fontFamily: fonts.bold, fontSize: 24, color: colors.text },
  statLabel: { ...typography.caption, color: colors.textMuted, textAlign: 'center' },
  sectionTitle: {
    ...typography.label,
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 1.2,
    marginTop: spacing.xl,
    marginBottom: spacing.md,
  },
  card: { marginBottom: spacing.sm, gap: 2 },
  errorTitle: { fontFamily: fonts.semibold, fontSize: 14, color: colors.text },
  helper: { ...typography.caption, color: colors.textMuted },
  mono: { fontFamily: fonts.mono, fontSize: 11, color: colors.textMuted, marginTop: 2 },
  pill: { borderRadius: radius.pill },
});
