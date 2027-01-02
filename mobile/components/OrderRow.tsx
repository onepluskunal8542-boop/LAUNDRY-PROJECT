import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, typography } from '@/constants/theme';
import { formatINR } from '@/utils/format';
import type { OrderListItem } from '@/types';

export function OrderRow({ order, onPress }: { order: OrderListItem; onPress: () => void }) {
  const closed = order.status === 'CLOSED';
  const settled = Number(order.remaining_balance) === 0;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Token ${order.token_display}, ${order.customer_name}`}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={styles.tokenBox}>
        <Text style={styles.token}>{order.token_display}</Text>
      </View>
      <View style={styles.main}>
        <Text style={styles.name} numberOfLines={1}>
          {order.customer_name}
        </Text>
        <Text style={styles.meta} numberOfLines={1}>
          {formatINR(order.estimated_total)} · {new Date(order.received_at).toLocaleDateString('en-IN')}
        </Text>
      </View>
      <View style={styles.right}>
        <View style={[styles.pill, closed ? styles.pillClosed : settled ? styles.pillSettled : styles.pillOpen]}>
          <Text style={[styles.pillText, closed ? styles.pillTextClosed : settled ? styles.pillTextSettled : styles.pillTextOpen]}>
            {closed ? 'CLOSED' : settled ? 'PAID' : 'OPEN'}
          </Text>
        </View>
        {!closed && !settled ? <Text style={styles.balance}>{formatINR(order.remaining_balance)} due</Text> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.sm,
    gap: spacing.md,
  },
  pressed: { opacity: 0.75 },
  tokenBox: {
    backgroundColor: colors.primarySoft,
    borderRadius: radius.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    minWidth: 74,
    alignItems: 'center',
  },
  token: { ...typography.subtitle, color: colors.primary, fontFamily: typography.monoFamily, letterSpacing: 1 },
  main: { flex: 1 },
  name: { ...typography.subtitle, color: colors.text },
  meta: { ...typography.caption, color: colors.textMuted },
  right: { alignItems: 'flex-end', gap: 4 },
  pill: { borderRadius: radius.pill, paddingHorizontal: spacing.sm, paddingVertical: 2 },
  pillOpen: { backgroundColor: colors.dangerSoft },
  pillSettled: { backgroundColor: colors.successSoft },
  pillClosed: { backgroundColor: colors.surfaceMuted },
  pillText: { ...typography.caption, fontWeight: '700' },
  pillTextOpen: { color: colors.danger },
  pillTextSettled: { color: colors.success },
  pillTextClosed: { color: colors.textMuted },
  balance: { ...typography.caption, color: colors.danger, fontWeight: '600' },
});
