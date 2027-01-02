import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { BrandMark } from '@/components/BrandMark';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { ErrorView, LoadingView } from '@/components/StateViews';
import { colors, radius, spacing, typography } from '@/constants/theme';
import { useAppUpdate } from '@/hooks/useAppUpdate';
import { useAuth } from '@/hooks/useAuth';
import { getMe } from '@/services/api';

export default function HomeScreen() {
  const { email, signOut } = useAuth();
  const { updateReady, isApplying, applyUpdate } = useAppUpdate();
  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: ['me'], queryFn: getMe });

  return (
    <Screen>
      <View style={styles.header}>
        <BrandMark size="small" showTagline={false} />
        <Button label="Sign out" variant="secondary" onPress={() => void signOut()} />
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

      {isLoading ? <LoadingView label="Loading shop details…" /> : null}
      {isError ? (
        <ErrorView message={error instanceof Error ? error.message : 'Unable to reach the server.'} onRetry={() => void refetch()} />
      ) : null}

      {data ? (
        <>
          <View style={styles.card}>
            <Text style={styles.caption}>SIGNED IN SHOP</Text>
            <Text style={styles.shopName}>{data.shop.name}</Text>
            <Text style={styles.meta}>Owner: {email ?? '—'}</Text>
            <Text style={styles.meta}>Currency: {data.shop.currency} · Timezone: {data.shop.timezone}</Text>
          </View>
          <View style={styles.card}>
            <Text style={styles.title}>Foundation ready</Text>
            <Text style={styles.body}>
              Authentication, cloud database connection and branding are active. Order creation, search, receipts and
              payments are enabled in the next approved phases.
            </Text>
          </View>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xl,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.md,
  },
  updateBanner: {
    backgroundColor: colors.surfaceMuted ?? colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    marginBottom: spacing.md,
    gap: spacing.sm,
  },
  updateText: { ...typography.body, color: colors.text },
  caption: { ...typography.label, color: colors.textMuted, marginBottom: spacing.sm },
  shopName: { ...typography.title, color: colors.text, marginBottom: spacing.sm },
  meta: { ...typography.caption, color: colors.textMuted },
  title: { ...typography.subtitle, color: colors.text, marginBottom: spacing.sm },
  body: { ...typography.body, color: colors.textMuted },
});
