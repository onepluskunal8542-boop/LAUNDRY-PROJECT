import React, { useCallback, useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { Screen } from '@/components/Screen';
import { TokenBadge } from '@/components/TokenBadge';
import { COMMON_ITEMS } from '@/constants/items';
import { colors, radius, spacing, touch, typography } from '@/constants/theme';
import { createOrder, getTokenPreview } from '@/services/api';
import { useAuth } from '@/hooks/useAuth';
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

export default function NewOrderScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { email } = useAuth();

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
    if (!Number.isFinite(total) || !Number.isFinite(advance)) return null;
    return Math.max(0, total - advance);
  }, [estimatedTotal, advanceAmount]);

  return (
    <Screen>
      <View style={styles.header}>
        <Button label="Back" variant="ghost" onPress={() => router.back()} />
        <Text style={styles.title}>New order</Text>
        <View style={styles.headerSpacer} />
      </View>

      <View style={styles.tokenCard}>
        <Text style={styles.tokenCaption}>THIS ORDER WILL GET</Text>
        {preview.isError ? (
          <Text style={styles.tokenError}>Token preview unavailable — retry</Text>
        ) : (
          <TokenBadge token={preview.data?.token_display ?? '— — — — —'} size="large" />
        )}
        <Text style={styles.tokenHint}>Reserved only when you tap Create order.</Text>
      </View>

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
        keyboardType="phone-pad"
      />

      <Text style={styles.sectionTitle}>Clothing items</Text>
      <View style={styles.chips}>
        {COMMON_ITEMS.map((item) => (
          <Pressable key={item} onPress={() => addItem(item)} style={styles.chip} accessibilityRole="button">
            <Text style={styles.chipText}>+ {item}</Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.customRow}>
        <TextInput
          style={styles.customInput}
          value={customItem}
          onChangeText={setCustomItem}
          placeholder="Other item (e.g. Lehenga)"
          placeholderTextColor={colors.textMuted}
          onSubmitEditing={() => addItem(customItem)}
          returnKeyType="done"
        />
        <Button label="Add" variant="secondary" onPress={() => addItem(customItem)} />
      </View>
      {errors.items ? <Text style={styles.error}>{errors.items}</Text> : null}

      {items.length > 0 ? (
        <View style={styles.itemList}>
          {items.map((item) => (
            <View key={item.name} style={styles.itemRow}>
              <Text style={styles.itemName} numberOfLines={1}>
                {item.name}
              </Text>
              <View style={styles.stepper}>
                <Pressable onPress={() => changeQuantity(item.name, -1)} style={styles.stepBtn} accessibilityLabel={`Decrease ${item.name}`}>
                  <Text style={styles.stepText}>−</Text>
                </Pressable>
                <Text style={styles.qty}>{item.quantity}</Text>
                <Pressable onPress={() => changeQuantity(item.name, 1)} style={styles.stepBtn} accessibilityLabel={`Increase ${item.name}`}>
                  <Text style={styles.stepText}>+</Text>
                </Pressable>
              </View>
            </View>
          ))}
          <Text style={styles.itemSummary}>{totalQuantity} item(s) · {items.length} line(s)</Text>
        </View>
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
              style={[styles.methodBtn, advanceMethod === method && styles.methodBtnActive]}
            >
              <Text style={[styles.methodText, advanceMethod === method && styles.methodTextActive]}>{method}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {balancePreview !== null && estimatedTotal.trim() ? (
        <Text style={styles.balance}>Balance after advance: {formatINR(balancePreview.toFixed(2))}</Text>
      ) : null}

      <Text style={styles.sectionTitle}>Delivery</Text>
      <Field
        label="Expected delivery date (YYYY-MM-DD)"
        value={deliveryDate}
        onChangeText={setDeliveryDate}
        error={errors.expectedDeliveryDate}
        keyboardType="numbers-and-punctuation"
      />

      {submitError ? (
        <View style={styles.submitError}>
          <Text style={styles.submitErrorText}>{submitError}</Text>
          <Button label="Dismiss" variant="ghost" onPress={() => setSubmitError(null)} />
        </View>
      ) : null}

      <Button
        label={mutation.isPending ? 'Creating order…' : 'Create order'}
        onPress={() => {
          setSubmitError(null);
          mutation.mutate();
        }}
        loading={mutation.isPending}
        disabled={mutation.isPending}
        style={styles.submit}
      />
      <Text style={styles.footnote}>Signed in as {email ?? 'owner'} · order is saved to the cloud, never offline.</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.lg },
  title: { ...typography.title, color: colors.text },
  headerSpacer: { width: 60 },
  tokenCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    marginBottom: spacing.xl,
    gap: spacing.sm,
  },
  tokenCaption: { ...typography.label, color: colors.textMuted, letterSpacing: 1.2 },
  tokenError: { ...typography.body, color: colors.danger },
  tokenHint: { ...typography.caption, color: colors.textMuted },
  sectionTitle: { ...typography.subtitle, color: colors.text, marginTop: spacing.md, marginBottom: spacing.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.md },
  chip: {
    backgroundColor: colors.primarySoft,
    borderRadius: radius.pill,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    minHeight: 36,
    justifyContent: 'center',
  },
  chipText: { ...typography.caption, color: colors.primary, fontWeight: '600' },
  customRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-end', marginBottom: spacing.md },
  customInput: {
    flex: 1,
    minHeight: 52,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    color: colors.text,
    ...typography.body,
  },
  error: { ...typography.caption, color: colors.danger, marginBottom: spacing.sm },
  itemList: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  itemRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: spacing.sm },
  itemName: { ...typography.body, color: colors.text, flex: 1 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  stepBtn: {
    width: 40,
    height: 40,
    borderRadius: radius.sm,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepText: { ...typography.subtitle, color: colors.primary },
  qty: { ...typography.subtitle, color: colors.text, minWidth: 28, textAlign: 'center' },
  itemSummary: { ...typography.caption, color: colors.textMuted, marginTop: spacing.sm },
  hint: { ...typography.caption, color: colors.textMuted, marginBottom: spacing.md },
  methodRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  methodBtn: {
    flex: 1,
    minHeight: touch.minHeight,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  methodBtnActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  methodText: { ...typography.label, color: colors.text },
  methodTextActive: { color: colors.white },
  balance: { ...typography.body, color: colors.text, marginBottom: spacing.md, fontWeight: '600' },
  submitError: {
    backgroundColor: colors.dangerSoft,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
    gap: spacing.sm,
  },
  submitErrorText: { ...typography.body, color: colors.danger },
  submit: { marginTop: spacing.sm },
  footnote: { ...typography.caption, color: colors.textMuted, textAlign: 'center', marginTop: spacing.md },
});
