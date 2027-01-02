import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { TokenBadge } from '@/components/TokenBadge';
import { colors, fonts, radius, shadow, spacing, typography } from '@/constants/theme';
import { formatINR, formatShortDate } from '@/utils/format';
import type { OrderListItem } from '@/types';

export function OrderRow({ order, onPress }: { order: OrderListItem; onPress: () => void }) {
  const closed = order.status === 'CLOSED';
  const settled = Number(order.remaining_balance) === 0;
  const status = closed ? 'CLOSED' : settled ? 'PAID' : 'OPEN';

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Token ${order.token_display}, ${order.customer_name}, ${status}`}
      style={({ pressed }) => [styles.row, shadow.card, pressed && styles.pressed]}
    >
      <TokenBadge token={order.token_display} size="small" />
      <View style={styles.main}>
        <Text style={styles.name} numberOfLines={1}>
          {order.customer_name}
        </Text>
        <Text style={styles.meta} numberOfLines={1}>
          {formatINR(order.estimated_total)} · {formatShortDate(order.received_at)}
        </Text>
      </View>
      <View style={styles.right}>
        <View style={[styles.pill, closed ? styles.pillClosed : settled ? styles.pillPaid : styles.pillOpen]}>
          <Text style={[styles.pillText, closed ? styles.pillTextClosed : settled ? styles.pillTextPaid : styles.pillTextOpen]}>
            {status}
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
  pressed: { opacity: 0.8 },
  main: { flex: 1, gap: 2 },
  name: { ...typography.bodyStrong, color: colors.text },
  meta: { ...typography.caption, color: colors.textMuted },
  right: { alignItems: 'flex-end', gap: 4 },
  pill: { borderRadius: radius.pill, paddingHorizontal: spacing.sm, paddingVertical: 3 },
  pillOpen: { backgroundColor: colors.warningSoft },
  pillPaid: { backgroundColor: colors.successSoft },
  pillClosed: { backgroundColor: colors.background },
  pillText: { fontFamily: fonts.bold, fontSize: 10.5, letterSpacing: 0.6 },
  pillTextOpen: { color: colors.warning },
  pillTextPaid: { color: colors.success },
  pillTextClosed: { color: colors.textMuted },
  balance: { ...typography.caption, color: colors.warning, fontFamily: fonts.semibold },
});
