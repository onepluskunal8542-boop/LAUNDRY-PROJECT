import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, typography } from '@/constants/theme';

export function TokenBadge({ token, size = 'medium' }: { token: string; size?: 'small' | 'medium' | 'large' }) {
  const large = size === 'large';
  const small = size === 'small';
  return (
    <View style={[styles.badge, large && styles.badgeLarge]}>
      <Text style={[styles.label, large && styles.labelLarge]}>TOKEN</Text>
      <Text style={[styles.value, large && styles.valueLarge]}>{token}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    backgroundColor: colors.primarySoft,
    borderRadius: radius.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
    alignSelf: 'flex-start',
  },
  badgeLarge: {
    alignSelf: 'stretch',
    paddingVertical: spacing.xl,
    borderRadius: radius.lg,
  },
  label: { ...typography.caption, color: colors.textMuted, letterSpacing: 1.5 },
  labelLarge: { fontSize: 13 },
  value: { ...typography.subtitle, color: colors.primary, fontFamily: typography.monoFamily, letterSpacing: 2 },
  valueLarge: { ...typography.token, color: colors.primary, fontSize: 44, lineHeight: 54 },
});
