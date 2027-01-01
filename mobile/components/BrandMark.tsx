import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { config } from '@/constants/config';
import { colors, radius, spacing, typography } from '@/constants/theme';

interface BrandMarkProps {
  size?: 'small' | 'large';
  showTagline?: boolean;
}

export function BrandMark({ size = 'large', showTagline = true }: BrandMarkProps) {
  const large = size === 'large';
  return (
    <View style={styles.container}>
      <Image
        source={require('@/assets/icon.png')}
        style={large ? styles.iconLarge : styles.iconSmall}
        accessibilityLabel="LaundryDesk logo"
      />
      <Text style={[styles.name, large ? styles.nameLarge : styles.nameSmall]}>{config.appName}</Text>
      {showTagline ? <Text style={styles.tagline}>{config.tagline}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'center' },
  iconLarge: { width: 92, height: 92, borderRadius: radius.lg, marginBottom: spacing.lg },
  iconSmall: { width: 44, height: 44, borderRadius: radius.md, marginBottom: spacing.sm },
  name: { color: colors.primary, fontWeight: '700' },
  nameLarge: { ...typography.display },
  nameSmall: { ...typography.title },
  tagline: { ...typography.caption, color: colors.textMuted, marginTop: spacing.xs, textAlign: 'center' },
});
