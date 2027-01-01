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
      <Text style={styles.title}>Unable to load</Text>
      <Text style={styles.caption}>{message}</Text>
      {onRetry ? <Button label="Try again" variant="secondary" onPress={onRetry} style={styles.action} /> : null}
    </View>
  );
}

export function EmptyView({ title, message }: { title: string; message: string }) {
  return (
    <View style={styles.state}>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.caption}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  state: { alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  errorBox: { backgroundColor: colors.dangerSoft, borderRadius: radius.md },
  title: { ...typography.subtitle, color: colors.text, textAlign: 'center', marginBottom: spacing.sm },
  caption: { ...typography.body, color: colors.textMuted, textAlign: 'center' },
  action: { marginTop: spacing.lg },
});
