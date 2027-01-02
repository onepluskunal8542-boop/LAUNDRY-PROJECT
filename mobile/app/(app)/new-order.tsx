import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Field } from '@/components/Field';
import { PageHeader } from '@/components/PageHeader';
import { Screen } from '@/components/Screen';
import { Banner } from '@/components/StateViews';
import { COMMON_ITEMS } from '@/constants/items';
import { colors, fonts, radius, spacing, typography } from '@/constants/theme';
import { createOrder, getTokenPreview } from '@/services/api';
import type { Order } from '@/types';
import { formatINR } from '@/utils/format';
import { newIdempotencyKey } from '@/utils/idempotency';
import { newOrderSchema } from '@/utils/validation';

interface DraftItem {
  name: string;
  quantity: number;
}

function isoDatePlus(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

const DELIVERY_PRESETS = [
  { label: 'Today', days: 0 },
  { label: 'Tomorrow', days: 1 },
  { label: 'In 2 days', days: 2 },
  { label: 'In 3 days', days: 3 },
] as const;

export default function NewOrderScreen() {
  const queryClient = useQueryClient();

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [items, setItems] = useState<DraftItem[]>([]);
  const [customItem, setCustomItem] = useState('');
  const [estimatedTotal, setEstimatedTotal] = useState('');
  const [advanceAmount, setAdvanceAmount] = useState('');
  const [advanceMethod, setAdvanceMethod] = useState<'CASH' | 'UPI'>('CASH');
  const [deliveryDate, setDeliveryDate] = useState(isoDatePlus(2));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);

  const preview = useQuery({ queryKey: ['token-preview'], queryFn: getTokenPreview, staleTime: 0 });

  const totalQuantity = useMemo(() => items.reduce((sum, item) => sum + item.quantity, 0), [items]);

  const addItem = useCallback((rawName: string) => {
    const name = rawName.trim().replace(/\s+/g, ' ');
    if (!name) return;
    setItems((current) => {
      const existing = current.findIndex((item) => item.name.toLowerCase() === name.toLowerCase());
      if (existing >= 0) {
        const found = current[existing];
        if (!found) return current;
        const next = [...current];
        next[existing] = { name: found.name, quantity: Math.min(999, found.quantity + 1) };
        return next;
      }
      return [...current, { name, quantity: 1 }];
    });
    setCustomItem('');
  }, []);

  const changeQuantity = useCallback((name: string, delta: number) => {
    setItems((current) =>
      current
        .map((item) => (item.name === name ? { ...item, quantity: item.quantity + delta } : item))
        .filter((item) => item.quantity > 0),
    );
  }, []);

  const mutation = useMutation({
    mutationFn: async () => {
      const parsed = newOrderSchema.safeParse({
        customerName,
        customerPhone,
        estimatedTotal,
        advanceAmount,
        expectedDeliveryDate: deliveryDate,
      });
      const fieldErrors: Record<string, string> = {};
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          fieldErrors[String(issue.path[0])] = issue.message;
        }
      }
      if (items.length === 0) fieldErrors.items = 'Add at least one clothing item.';
      if (advanceAmount.trim()) {
        const advance = Number(advanceAmount);
        const total = Number(estimatedTotal);
        if (Number.isFinite(advance) && Number.isFinite(total) && advance > total) {
          fieldErrors.advanceAmount = 'Advance cannot be more than the total.';
        }
      }
      setErrors(fieldErrors);
      if (Object.keys(fieldErrors).length > 0) throw new Error('VALIDATION');

      return createOrder(
        {
          customer: { full_name: customerName.trim(), phone: customerPhone.trim() },
          items: items.map((item) => ({ item_name: item.name, quantity: item.quantity })),
          estimated_total: Number(estimatedTotal).toFixed(2),
          advance_amount: advanceAmount.trim() ? Number(advanceAmount).toFixed(2) : '0.00',
          advance_method: advanceMethod,
          expected_delivery_date: deliveryDate,
        },
        newIdempotencyKey('order'),
      );
    },
    onSuccess: (order: Order) => {
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['orders'] });
      void queryClient.invalidateQueries({ queryKey: ['token-preview'] });
      router.replace({ pathname: '/(app)/order/[id]', params: { id: order.id, created: '1' } });
    },
    onError: (error: Error) => {
      if (error.message === 'VALIDATION') return;
      setSubmitError(error.message);
    },
  });

  const balancePreview = useMemo(() => {
    const total = Number(estimatedTotal);
    const advance = Number(advanceAmount || 0);
    if (!estimatedTotal.trim() || !Number.isFinite(total) || !Number.isFinite(advance)) return null;
    return Math.max(0, total - advance);
  }, [estimatedTotal, advanceAmount]);

  return (
    <Screen>
      <PageHeader title="New order" subtitle="Handwritten tag still goes on the clothes" onBack={() => router.back()} />

      <Card style={styles.tokenCard}>
        <View style={styles.tokenRow}>
          <View style={styles.flex}>
            <Text style={styles.tokenCaption}>NEXT TOKEN</Text>
            <Text style={styles.tokenValue}>{preview.data?.token_display ?? '— — — — —'}</Text>
            <Text style={styles.tokenHint}>Given only when you tap Create order.</Text>
          </View>
          {preview.isError ? <Text style={styles.tokenError}>Unavailable</Text> : null}
        </View>
      </Card>

      <Text style={styles.sectionTitle}>Customer</Text>
      <Field
        label="Customer name"
        placeholder="e.g. Ravi Kumar"
        value={customerName}
        onChangeText={setCustomerName}
        error={errors.customerName}
        autoCapitalize="words"
        returnKeyType="next"
      />
      <Field
        label="Mobile number"
        placeholder="10-digit mobile"
        value={customerPhone}
        onChangeText={setCustomerPhone}
        error={errors.customerPhone}
        keyboardType="number-pad"
        maxLength={10}
        hint="Used for the WhatsApp receipt only."
      />

      <Text style={styles.sectionTitle}>Clothes</Text>
      <View style={styles.chips}>
        {COMMON_ITEMS.map((item) => (
          <Pressable
            key={item}
            onPress={() => addItem(item)}
            style={({ pressed }) => [styles.chip, pressed && styles.chipPressed]}
            accessibilityRole="button"
            accessibilityLabel={`Add ${item}`}
          >
            <Text style={styles.chipText}>+ {item}</Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.customRow}>
        <TextInput
          style={styles.customInput}
          value={customItem}
          onChangeText={setCustomItem}
          placeholder="Other item…"
          placeholderTextColor={colors.textMuted}
          onSubmitEditing={() => addItem(customItem)}
          returnKeyType="done"
        />
        <Button label="Add" variant="secondary" onPress={() => addItem(customItem)} />
      </View>
      {errors.items ? <Text style={styles.error}>{errors.items}</Text> : null}

      {items.length > 0 ? (
        <Card style={styles.itemCard}>
          {items.map((item, index) => (
            <View key={item.name} style={[styles.itemRow, index > 0 && styles.itemRowDivider]}>
              <Text style={styles.itemName} numberOfLines={1}>
                {item.name}
              </Text>
              <View style={styles.stepper}>
                <Pressable
                  onPress={() => changeQuantity(item.name, -1)}
                  style={styles.stepBtn}
                  accessibilityRole="button"
                  accessibilityLabel={`Decrease ${item.name}`}
                >
                  <Text style={styles.stepText}>−</Text>
                </Pressable>
                <Text style={styles.qty}>{item.quantity}</Text>
                <Pressable
                  onPress={() => changeQuantity(item.name, 1)}
                  style={styles.stepBtn}
                  accessibilityRole="button"
                  accessibilityLabel={`Increase ${item.name}`}
                >
                  <Text style={styles.stepText}>+</Text>
                </Pressable>
              </View>
            </View>
          ))}
          <Text style={styles.itemSummary}>
            {totalQuantity} item{totalQuantity === 1 ? '' : 's'} · {items.length} line{items.length === 1 ? '' : 's'}
          </Text>
        </Card>
      ) : (
        <Text style={styles.hint}>Tap an item above to add it.</Text>
      )}

      <Text style={styles.sectionTitle}>Payment</Text>
      <Field
        label="Total amount (₹)"
        placeholder="e.g. 850"
        value={estimatedTotal}
        onChangeText={setEstimatedTotal}
        error={errors.estimatedTotal}
        keyboardType="decimal-pad"
      />
      <Field
        label="Advance received (optional)"
        placeholder="e.g. 200"
        value={advanceAmount}
        onChangeText={setAdvanceAmount}
        error={errors.advanceAmount}
        keyboardType="decimal-pad"
      />
      {Number(advanceAmount) > 0 ? (
        <View style={styles.methodRow}>
          {(['CASH', 'UPI'] as const).map((method) => (
            <Pressable
              key={method}
              onPress={() => setAdvanceMethod(method)}
              accessibilityRole="radio"
              accessibilityState={{ selected: advanceMethod === method }}
              style={[styles.methodBtn, advanceMethod === method && styles.methodBtnActive]}
            >
              <Text style={[styles.methodText, advanceMethod === method && styles.methodTextActive]}>{method}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {balancePreview !== null ? (
        <Card style={styles.balanceCard}>
          <View>
            <Text style={styles.balanceLabel}>BALANCE AFTER ADVANCE</Text>
            <Text style={styles.balanceHint}>Calculated by the server when saved.</Text>
          </View>
          <Text style={styles.balanceValue}>{formatINR(balancePreview.toFixed(2))}</Text>
        </Card>
      ) : null}

      <Text style={styles.sectionTitle}>Delivery</Text>
      <View style={styles.presetRow}>
        {DELIVERY_PRESETS.map((preset) => {
          const value = isoDatePlus(preset.days);
          const active = deliveryDate === value;
          return (
            <Pressable
              key={preset.label}
              onPress={() => setDeliveryDate(value)}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
              style={[styles.preset, active && styles.presetActive]}
            >
              <Text style={[styles.presetText, active && styles.presetTextActive]}>{preset.label}</Text>
            </Pressable>
          );
        })}
      </View>
      <Field
        label="Expected delivery date"
        value={deliveryDate}
        onChangeText={setDeliveryDate}
        error={errors.expectedDeliveryDate}
        keyboardType="numbers-and-punctuation"
        hint="Format YYYY-MM-DD"
      />

      {submitError ? <Banner tone="error" message={submitError} onDismiss={() => setSubmitError(null)} /> : null}

      <Button
        label="Create order"
        onPress={() => {
          setSubmitError(null);
          mutation.mutate();
        }}
        loading={mutation.isPending}
        disabled={mutation.isPending}
        size="large"
      />
      <Text style={styles.footnote}>Saved to the cloud immediately. Never queued offline.</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  tokenCard: { marginBottom: spacing.xl },
  tokenRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  tokenCaption: { ...typography.label, color: colors.textMuted, letterSpacing: 1.4 },
  tokenValue: { ...typography.token, color: colors.primary, marginTop: 2 },
  tokenHint: { ...typography.caption, color: colors.textMuted, marginTop: 2 },
  tokenError: { ...typography.caption, color: colors.danger },
  sectionTitle: {
    ...typography.label,
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 1.2,
    marginTop: spacing.sm,
    marginBottom: spacing.md,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.md },
  chip: {
    backgroundColor: colors.primarySoft,
    borderRadius: radius.pill,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    minHeight: 40,
    justifyContent: 'center',
  },
  chipPressed: { opacity: 0.75 },
  chipText: { ...typography.caption, color: colors.primary, fontFamily: fonts.semibold },
  customRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center', marginBottom: spacing.md },
  customInput: {
    flex: 1,
    minHeight: 52,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    color: colors.charcoal,
    fontFamily: fonts.regular,
    fontSize: 16,
  },
  error: { ...typography.caption, color: colors.danger, marginBottom: spacing.sm },
  itemCard: { marginBottom: spacing.md },
  itemRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: spacing.md, gap: spacing.md },
  itemRowDivider: { borderTopWidth: 1, borderTopColor: colors.border },
  itemName: { ...typography.body, color: colors.text, flex: 1 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  stepBtn: {
    width: 44,
    height: 44,
    borderRadius: radius.sm,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepText: { fontFamily: fonts.semibold, fontSize: 20, color: colors.primary, lineHeight: 24 },
  qty: { fontFamily: fonts.semibold, fontSize: 17, color: colors.text, minWidth: 30, textAlign: 'center' },
  itemSummary: { ...typography.caption, color: colors.textMuted, marginTop: spacing.sm },
  hint: { ...typography.caption, color: colors.textMuted, marginBottom: spacing.md },
  methodRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  methodBtn: {
    flex: 1,
    minHeight: 52,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  methodBtnActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  methodText: { ...typography.label, color: colors.text },
  methodTextActive: { color: colors.white },
  balanceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
    gap: spacing.md,
  },
  balanceLabel: { ...typography.label, color: colors.textMuted, letterSpacing: 1.1 },
  balanceHint: { ...typography.caption, color: colors.textMuted },
  balanceValue: { ...typography.amount, color: colors.warning },
  presetRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.md },
  preset: {
    minHeight: 44,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    justifyContent: 'center',
  },
  presetActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  presetText: { ...typography.caption, color: colors.text },
  presetTextActive: { color: colors.white, fontFamily: fonts.semibold },
  footnote: { ...typography.caption, color: colors.textMuted, textAlign: 'center', marginTop: spacing.md },
});
