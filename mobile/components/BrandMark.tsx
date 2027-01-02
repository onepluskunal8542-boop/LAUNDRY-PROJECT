import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, fonts, radius, spacing, typography } from '@/constants/theme';

/**
 * In-app wordmark. Drawn with primitives (no image asset) so it always matches
 * the locked palette and needs no native asset pipeline.
 */
export function BrandMark({
  size = 'large',
  showTagline = true,
}: {
  size?: 'small' | 'large';
  showTagline?: boolean;
}) {
  const small = size === 'small';
  return (
    <View style={[styles.row, small ? styles.rowSmall : styles.column]}>
      <View style={[styles.mark, small ? styles.markSmall : styles.markLarge]}>
        <Text style={[styles.monogram, small && styles.monogramSmall]}>LD</Text>
      </View>
      <View style={small ? undefined : styles.centered}>
        <Text style={[styles.wordmark, small && styles.wordmarkSmall]}>LaundryDesk</Text>
        {showTagline ? <Text style={styles.tagline}>Every Order. One Token. Zero Confusion.</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: 'center' },
  rowSmall: { flexDirection: 'row', gap: spacing.sm },
  column: { gap: spacing.md },
  centered: { alignItems: 'center' },
  mark: {
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markLarge: { width: 76, height: 76, borderRadius: radius.lg },
  markSmall: { width: 38, height: 38, borderRadius: radius.sm },
  monogram: { fontFamily: fonts.bold, fontSize: 28, color: colors.gold, letterSpacing: 1 },
  monogramSmall: { fontSize: 15, letterSpacing: 0.5 },
  wordmark: { fontFamily: fonts.bold, fontSize: 26, color: colors.primary, letterSpacing: -0.5 },
  wordmarkSmall: { fontSize: 17, letterSpacing: -0.2 },
  tagline: { ...typography.caption, color: colors.textMuted, textAlign: 'center', marginTop: 2 },
});
