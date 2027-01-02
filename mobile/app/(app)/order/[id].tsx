import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { Screen } from '@/components/Screen';
import { ErrorView, LoadingView } from '@/components/StateViews';
import { TokenBadge } from '@/components/TokenBadge';
import { colors, radius, spacing, touch, typography } from '@/constants/theme';
import { closeOrder, getOrder, getReceipt, markReceiptSent, recordPayment } from '@/services/api';
import { formatINR } from '@/utils/format';
import { newIdempotencyKey } from '@/utils/idempotency';
import { openWhatsApp } from '@/utils/whatsapp';
import { paymentSchema } from '@/utils/validation';

export default function OrderDetailScreen() {
  const { id, created } = useLocalSearchParams<{ id: string; created?: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<'CASH' | 'UPI'>('CASH');
  const [amountError, setAmountError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [bannerTone, setBannerTone] = useState<'info' | 'error'>('info');

  const orderQuery = useQuery({ queryKey: ['order', id], queryFn: () => getOrder(String(id)), enabled: Boolean(id) });

  const refresh = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['order', id] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    void queryClient.invalidateQueries({ queryKey: ['orders'] });
  }, [queryClient, id]);

  const paymentMutation = useMutation({
    mutationFn: async () => {
      const parsed = paymentSchema.safeParse({ amount });
      if (!parsed.success) {
        setAmountError(parsed.error.issues[0]?.message ?? 'Enter a valid amount.');
        throw new Error('VALIDATION');
      }
      setAmountError(null);
      return recordPayment(String(id), Number(amount).toFixed(2), method, newIdempotencyKey('pay'));
    },
    onSuccess: () => {
      setAmount('');
      setBannerTone('info');
      setBanner('Payment recorded.');
      refresh();
    },
    onError: (error: Error) => {
      if (error.message === 'VALIDATION') return;
      setBannerTone('error');
      setBanner(error.message);
    },
  });

  const closeMutation = useMutation({
    mutationFn: () => closeOrder(String(id)),
    onSuccess: () => {
      setBannerTone('info');
      setBanner('Order closed.');
      refresh();
    },
    onError: (error: Error) => {
      setBannerTone('error');
      setBanner(error.message);
    },
  });

  const [receiptBusy, setReceiptBusy] = useState(false);

  const sendReceipt = useCallback(async () => {
    setReceiptBusy(true);
    try {
      const receipt = await getReceipt(String(id));
      const result = await openWhatsApp(receipt.wa_url);
      if (!result.ok) {
        setBannerTone('error');
        setBanner(result.message ?? 'WhatsApp could not be opened.');
        return;
      }
      // The owner has reviewed and opened WhatsApp; we only record a manual confirmation.
      await markReceiptSent(String(id));
      setBannerTone('info');
      setBanner('WhatsApp opened with the receipt. Send it to the customer, then it stays marked as sent.');
      refresh();
    } catch (error) {
      setBannerTone('error');
      setBanner(error instanceof Error ? error.message : 'Could not prepare the receipt.');
    } finally {
      setReceiptBusy(false);
    }
  }, [id, refresh]);

  if (orderQuery.isLoading) {
    return (
      <Screen>
        <LoadingView label="Loading order…" />
      </Screen>
    );
  }

  if (orderQuery.isError || !orderQuery.data) {
    return (
      <Screen>
        <ErrorView
          message={orderQuery.error instanceof Error ? orderQuery.error.message : 'Order could not be loaded.'}
          onRetry={() => void orderQuery.refetch()}
        />
        <Button label="Back to orders" variant="secondary" onPress={() => router.replace('/(app)/home')} />
      </Screen>
    );
  }

  const order = orderQuery.data;
  const balance = Number(order.remaining_balance);
  const isClosed = order.status === 'CLOSED';

  return (
    <Screen>
      <View style={styles.header}>
        <Button label="Back" variant="ghost" onPress={() => router.replace('/(app)/home')} />
        <Text style={styles.headerTitle}>{created === '1' ? 'Order created' : 'Order details'}</Text>
        <View style={styles.headerSpacer} />
      </View>

      <View style={styles.tokenCard}>
        <TokenBadge token={order.token_display} size="large" />
        <Text style={styles.customerName}>{order.customer.full_name}</Text>
        <Text style={styles.customerPhone}>{order.customer.phone_display ?? order.customer.phone_e164}</Text>
        <View style={[styles.statusPill, isClosed ? styles.statusClosed : balance === 0 ? styles.statusPaid : styles.statusOpen]}>
          <Text style={[styles.statusText, isClosed ? styles.statusTextClosed : balance === 0 ? styles.statusTextPaid : styles.statusTextOpen]}>
            {isClosed ? 'CLOSED' : balance === 0 ? 'PAID · READY TO CLOSE' : 'OPEN'}
          </Text>
        </View>
      </View>

      {banner ? (
        <View style={[styles.banner, bannerTone === 'error' ? styles.bannerError : styles.bannerInfo]}>
          <Text style={[styles.bannerText, bannerTone === 'error' ? styles.bannerTextError : styles.bannerTextInfo]}>{banner}</Text>
          <Pressable onPress={() => setBanner(null)} accessibilityRole="button">
            <Text style={styles.bannerDismiss}>Dismiss</Text>
          </Pressable>
        </View>
      ) : null}

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Items</Text>
        {order.items.map((item) => (
          <View key={item.id} style={styles.lineRow}>
            <Text style={styles.lineLabel}>
              {item.quantity} × {item.item_name}
            </Text>
          </View>
        ))}
        <View style={styles.divider} />
        <View style={styles.lineRow}>
          <Text style={styles.lineLabel}>Total</Text>
          <Text style={styles.lineValue}>{formatINR(order.estimated_total)}</Text>
        </View>
        <View style={styles.lineRow}>
          <Text style={styles.lineLabel}>Received</Text>
          <Text style={styles.lineValue}>{formatINR(order.total_received)}</Text>
        </View>
        <View style={styles.lineRow}>
          <Text style={[styles.lineLabel, styles.strong]}>Balance</Text>
          <Text style={[styles.lineValue, balance > 0 ? styles.balanceDue : styles.balanceClear]}>
            {formatINR(order.remaining_balance)}
          </Text>
        </View>
        <Text style={styles.metaText}>
          Received {new Date(order.received_at).toLocaleString('en-IN')} · Delivery {order.expected_delivery_date}
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Payment history</Text>
        {order.payments.length === 0 ? (
          <Text style={styles.metaText}>No payments recorded yet.</Text>
        ) : (
          order.payments.map((payment) => (
            <View key={payment.id} style={styles.lineRow}>
              <Text style={styles.lineLabel}>
                {payment.method} · {new Date(payment.created_at).toLocaleString('en-IN')}
              </Text>
              <Text style={styles.lineValue}>{formatINR(payment.amount)}</Text>
            </View>
          ))
        )}
        <Text style={styles.metaText}>Payments cannot be edited or deleted. Records are permanent.</Text>
      </View>

      {!isClosed ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Record payment</Text>
          <Field
            label="Amount (₹)"
            placeholder={balance > 0 ? `Up to ${balance.toFixed(2)}` : '0.00'}
            value={amount}
            onChangeText={setAmount}
            error={amountError}
            keyboardType="decimal-pad"
          />
          <View style={styles.methodRow}>
            {(['CASH', 'UPI'] as const).map((option) => (
              <Pressable
                key={option}
                onPress={() => setMethod(option)}
                style={[styles.methodBtn, method === option && styles.methodBtnActive]}
                accessibilityRole="button"
              >
                <Text style={[styles.methodText, method === option && styles.methodTextActive]}>{option}</Text>
              </Pressable>
            ))}
          </View>
          <Button
            label={paymentMutation.isPending ? 'Recording…' : 'Record payment'}
            onPress={() => paymentMutation.mutate()}
            loading={paymentMutation.isPending}
            disabled={paymentMutation.isPending || balance === 0}
          />
          {balance === 0 ? <Text style={styles.metaText}>Balance is settled. Close the order below.</Text> : null}
        </View>
      ) : null}

      <Button
        label={receiptBusy ? 'Opening WhatsApp…' : order.receipt_sent_at ? 'Send receipt again on WhatsApp' : 'Send receipt on WhatsApp'}
        variant="secondary"
        onPress={() => void sendReceipt()}
        loading={receiptBusy}
        style={styles.spaced}
      />
      <Text style={styles.metaText}>
        {order.receipt_sent_at
          ? `Receipt marked sent ${new Date(order.receipt_sent_at).toLocaleString('en-IN')} (manual confirmation).`
          : 'Opening WhatsApp does not guarantee delivery — you send the message yourself.'}
      </Text>

      {!isClosed ? (
        <Button
          label={closeMutation.isPending ? 'Closing…' : balance === 0 ? 'Close order' : 'Close order (balance due)'}
          onPress={() => closeMutation.mutate()}
          loading={closeMutation.isPending}
          disabled={closeMutation.isPending || balance > 0}
          style={styles.spaced}
        />
      ) : (
        <View style={styles.closedNote}>
          <Text style={styles.closedNoteText}>
            Closed {order.closed_at ? new Date(order.closed_at).toLocaleString('en-IN') : ''} · history retained.
          </Text>
          {closeMutation.isPending ? <ActivityIndicator color={colors.primary} /> : null}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.lg },
  headerTitle: { ...typography.title, color: colors.text },
  headerSpacer: { width: 60 },
  tokenCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    marginBottom: spacing.md,
    gap: spacing.xs,
  },
  customerName: { ...typography.subtitle, color: colors.text, marginTop: spacing.md },
  customerPhone: { ...typography.body, color: colors.textMuted },
  statusPill: { alignSelf: 'flex-start', borderRadius: radius.pill, paddingHorizontal: spacing.md, paddingVertical: 4, marginTop: spacing.sm },
  statusOpen: { backgroundColor: colors.dangerSoft },
  statusPaid: { backgroundColor: colors.successSoft },
  statusClosed: { backgroundColor: colors.surfaceMuted },
  statusText: { ...typography.caption, fontWeight: '700' },
  statusTextOpen: { color: colors.danger },
  statusTextPaid: { color: colors.success },
  statusTextClosed: { color: colors.textMuted },
  banner: { borderRadius: radius.md, padding: spacing.md, marginBottom: spacing.md, gap: spacing.xs },
  bannerInfo: { backgroundColor: colors.successSoft },
  bannerError: { backgroundColor: colors.dangerSoft },
  bannerText: { ...typography.body },
  bannerTextInfo: { color: colors.success },
  bannerTextError: { color: colors.danger },
  bannerDismiss: { ...typography.caption, color: colors.textMuted, textDecorationLine: 'underline' },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  cardTitle: { ...typography.subtitle, color: colors.text, marginBottom: spacing.md },
  lineRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4, gap: spacing.md },
  lineLabel: { ...typography.body, color: colors.textMuted, flexShrink: 1 },
  lineValue: { ...typography.body, color: colors.text, fontWeight: '600' },
  strong: { color: colors.text, fontWeight: '700' },
  balanceDue: { color: colors.danger },
  balanceClear: { color: colors.success },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: spacing.sm },
  metaText: { ...typography.caption, color: colors.textMuted, marginTop: spacing.sm },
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
  spaced: { marginTop: spacing.sm, marginBottom: spacing.sm },
  closedNote: { backgroundColor: colors.surfaceMuted, borderRadius: radius.md, padding: spacing.md, marginTop: spacing.sm },
  closedNoteText: { ...typography.body, color: colors.textMuted },
});
