import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, fonts, radius, spacing } from '@/constants/theme';

export function TokenBadge({
  token,
  size = 'medium',
  caption = 'TOKEN',
}: {
  token: string;
  size?: 'small' | 'medium' | 'large';
  caption?: string;
}) {
  if (size === 'small') {
    return (
      <View style={styles.small}>
        <Text style={styles.smallToken}>{token}</Text>
      </View>
    );
  }

  const large = size === 'large';
  return (
    <View style={[styles.badge, large && styles.badgeLarge]}>
      <Text style={[styles.caption, large && styles.captionLarge]}>{caption}</Text>
      <Text style={[styles.token, large && styles.tokenLarge]}>{token}</Text>
      {large ? <View style={styles.goldRule} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  small: {
    backgroundColor: colors.goldSoft,
    borderRadius: radius.sm,
    paddingVertical: 6,
    paddingHorizontal: spacing.md,
    minWidth: 66,
    alignItems: 'center',
  },
  smallToken: { fontFamily: fonts.bold, fontSize: 16, color: colors.primary, letterSpacing: 1.5 },
  badge: {
    backgroundColor: colors.primary,
    borderRadius: radius.lg,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 2,
  },
  badgeLarge: { alignSelf: 'stretch', paddingVertical: spacing.xl },
  caption: { fontFamily: fonts.semibold, fontSize: 11, letterSpacing: 2, color: colors.gold },
  captionLarge: { fontSize: 12.5, letterSpacing: 3 },
  token: { fontFamily: fonts.bold, fontSize: 26, letterSpacing: 4, color: colors.white },
  tokenLarge: { fontSize: 56, lineHeight: 64, letterSpacing: 8 },
  goldRule: { width: 48, height: 2, borderRadius: 2, backgroundColor: colors.gold, marginTop: spacing.sm },
});
