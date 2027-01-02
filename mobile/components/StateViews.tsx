import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/components/Button';
import { colors, radius, spacing, typography } from '@/constants/theme';

export function LoadingView({ label = 'Loading…' }: { label?: string }) {
  return (
    <View style={styles.state}>
      <ActivityIndicator color={colors.primary} size="large" />
      <Text style={styles.caption}>{label}</Text>
    </View>
  );
}

export function ErrorView({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <View style={[styles.state, styles.errorBox]}>
      <Text style={styles.title}>Could not load</Text>
      <Text style={styles.caption}>{message}</Text>
      {onRetry ? <Button label="Try again" variant="secondary" onPress={onRetry} style={styles.action} /> : null}
    </View>
  );
}

export function EmptyView({
  title,
  message,
  action,
}: {
  title: string;
  message: string;
  action?: React.ReactNode;
}) {
  return (
    <View style={styles.state}>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.caption}>{message}</Text>
      {action ? <View style={styles.action}>{action}</View> : null}
    </View>
  );
}

export function Banner({
  tone = 'info',
  message,
  onDismiss,
}: {
  tone?: 'info' | 'success' | 'warning' | 'error';
  message: string;
  onDismiss?: () => void;
}) {
  const palette = {
    info: { bg: colors.primarySoft, fg: colors.primary },
    success: { bg: colors.successSoft, fg: colors.success },
    warning: { bg: colors.warningSoft, fg: colors.warning },
    error: { bg: colors.dangerSoft, fg: colors.danger },
  }[tone];

  return (
    <View style={[styles.banner, { backgroundColor: palette.bg }]}>
      <Text style={[styles.bannerText, { color: palette.fg }]}>{message}</Text>
      {onDismiss ? (
        <Text onPress={onDismiss} style={[styles.bannerDismiss, { color: palette.fg }]}>
          Dismiss
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  state: { alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: spacing.sm },
  errorBox: { backgroundColor: colors.dangerSoft, borderRadius: radius.lg },
  title: { ...typography.subtitle, color: colors.text, textAlign: 'center' },
  caption: { ...typography.body, color: colors.textMuted, textAlign: 'center' },
  action: { marginTop: spacing.md, alignSelf: 'stretch' },
  banner: {
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  bannerText: { ...typography.body, flex: 1 },
  bannerDismiss: { ...typography.label, textDecorationLine: 'underline' },
});
