import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Image, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Field } from '@/components/Field';
import { PageHeader } from '@/components/PageHeader';
import { Screen } from '@/components/Screen';
import { Banner, ErrorView, LoadingView } from '@/components/StateViews';
import { TokenBadge } from '@/components/TokenBadge';
import { colors, fonts, radius, spacing, typography } from '@/constants/theme';
import {
  closeOrder,
  getOrder,
  getReceipt,
  getUpiLink,
  getUpiQrDataUri,
  markReceiptSent,
  recordPayment,
} from '@/services/api';
import { asArray, asNumber } from '@/utils/safe';
import { formatDayLabel, formatINR, formatTime } from '@/utils/format';
import { newIdempotencyKey } from '@/utils/idempotency';
import { openWhatsApp } from '@/utils/whatsapp';
import { paymentSchema } from '@/utils/validation';

const QUICK_AMOUNTS = [100, 200, 500, 1000, 2000];

export default function OrderDetailScreen() {
  const { id, created } = useLocalSearchParams<{ id: string; created?: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const orderId = String(id);

  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<'CASH' | 'UPI'>('CASH');
  const [note, setNote] = useState('');
  const [amountError, setAmountError] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ tone: 'success' | 'error' | 'info'; message: string } | null>(
    created === '1' ? { tone: 'success', message: 'Order created. Give the customer this token number.' } : null,
  );
  const [confirmClose, setConfirmClose] = useState(false);
  const [receiptBusy, setReceiptBusy] = useState(false);

  const orderQuery = useQuery({ queryKey: ['order', orderId], queryFn: () => getOrder(orderId), enabled: Boolean(id) });

  const refresh = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['order', orderId] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    void queryClient.invalidateQueries({ queryKey: ['orders'] });
  }, [queryClient, orderId]);

  const order = orderQuery.data;
  const balance = order ? asNumber(order.remaining_balance) : 0;
  const items = asArray<NonNullable<typeof order>['items'][number]>(order?.items);
  const payments = asArray<NonNullable<typeof order>['payments'][number]>(order?.payments);
  const isClosed = order?.status === 'CLOSED';

  const upiLink = useQuery({
    queryKey: ['upi-link', orderId],
    queryFn: () => getUpiLink(orderId),
    enabled: Boolean(order) && !isClosed && balance > 0,
    retry: false,
    staleTime: 60_000,
  });

  const upiQr = useQuery({
    queryKey: ['upi-qr', orderId, order?.remaining_balance],
    queryFn: () => getUpiQrDataUri(orderId),
    enabled: Boolean(order) && !isClosed && balance > 0 && Boolean(upiLink.data),
    retry: false,
    staleTime: 0,
  });

  const paymentMutation = useMutation({
    mutationFn: async () => {
      const parsed = paymentSchema.safeParse({ amount });
      if (!parsed.success) {
        setAmountError(parsed.error.issues[0]?.message ?? 'Enter a valid amount.');
        throw new Error('VALIDATION');
      }
      const value = Number(amount);
      if (Number.isFinite(value) && value > balance) {
        setAmountError(`Cannot exceed the balance of ${formatINR(order?.remaining_balance ?? '0')}.`);
        throw new Error('VALIDATION');
      }
      setAmountError(null);
      return recordPayment(orderId, value.toFixed(2), method, newIdempotencyKey('pay'), note.trim() || null);
    },
    onSuccess: (updated) => {
      setAmount('');
      setNote('');
      setBanner({
        tone: 'success',
        message: `Payment recorded. Balance is now ${formatINR(updated.remaining_balance)}.`,
      });
      refresh();
    },
    onError: (error: Error) => {
      if (error.message === 'VALIDATION') return;
      setBanner({ tone: 'error', message: error.message });
    },
  });

  const closeMutation = useMutation({
    mutationFn: () => closeOrder(orderId),
    onSuccess: () => {
      setConfirmClose(false);
      setBanner({ tone: 'success', message: 'Order closed. The record is kept forever.' });
      refresh();
    },
    onError: (error: Error) => {
      setConfirmClose(false);
      setBanner({ tone: 'error', message: error.message });
    },
  });

  const sendReceipt = useCallback(async () => {
    setReceiptBusy(true);
    try {
      const receipt = await getReceipt(orderId);
      const result = await openWhatsApp(receipt.wa_url);
      if (!result.ok) {
        setBanner({ tone: 'error', message: result.message ?? 'WhatsApp could not be opened.' });
        return;
      }
      await markReceiptSent(orderId);
      setBanner({
        tone: 'info',
        message: 'WhatsApp opened with the receipt. Send the message yourself — nothing is claimed as delivered.',
      });
      refresh();
    } catch (error) {
      setBanner({
        tone: 'error',
        message: error instanceof Error ? error.message : 'Could not prepare the receipt.',
      });
    } finally {
      setReceiptBusy(false);
    }
  }, [orderId, refresh]);

  const quickAmounts = useMemo(() => {
    const chips = new Set<string>();
    if (balance > 0) chips.add(balance.toFixed(2));
    for (const value of QUICK_AMOUNTS) if (value < balance) chips.add(value.toFixed(2));
    return Array.from(chips).slice(0, 4);
  }, [balance]);

  const openUpiApp = useCallback(async () => {
    const payload = upiLink.data?.payload;
    if (!payload) return;
    const supported = await Linking.canOpenURL(payload).catch(() => false);
    if (!supported) {
      setBanner({ tone: 'error', message: 'No UPI app found on this phone. Scan the QR instead.' });
      return;
    }
    await Linking.openURL(payload);
  }, [upiLink.data]);

  if (orderQuery.isLoading) {
    return (
      <Screen>
        <LoadingView label="Loading order…" />
      </Screen>
    );
  }

  if (orderQuery.isError || !order) {
    return (
      <Screen>
        <PageHeader title="Order" onBack={() => router.back()} />
        <ErrorView
          message={orderQuery.error instanceof Error ? orderQuery.error.message : 'Order could not be loaded.'}
          onRetry={() => void orderQuery.refetch()}
        />
        <Button label="Back to orders" variant="secondary" onPress={() => router.replace('/(app)/(tabs)/orders')} />
      </Screen>
    );
  }

  const settled = balance === 0;
  const statusLabel = isClosed ? 'CLOSED' : settled ? 'PAID · READY TO CLOSE' : 'OPEN';
  const upiUnavailable = upiLink.isError;

  return (
    <Screen>
      <PageHeader
        title={`Token ${order.token_display}`}
        subtitle={formatDayLabel(order.received_at)}
        onBack={() => router.replace('/(app)/(tabs)/home')}
      />

      {banner ? <Banner tone={banner.tone} message={banner.message} onDismiss={() => setBanner(null)} /> : null}

      <Card style={styles.heroCard} padded={false}>
        <View style={styles.heroTop}>
          <TokenBadge token={order.token_display} size="large" />
        </View>
        <View style={styles.heroBody}>
          <View style={styles.heroRow}>
            <View style={styles.flex}>
              <Text style={styles.customerName} numberOfLines={1}>
                {order.customer.full_name}
              </Text>
              <Text style={styles.customerPhone}>{order.customer.phone_display ?? order.customer.phone_e164}</Text>
            </View>
            <View
              style={[styles.statusPill, isClosed ? styles.statusClosed : settled ? styles.statusPaid : styles.statusOpen]}
            >
              <Text
                style={[
                  styles.statusText,
                  isClosed ? styles.statusTextClosed : settled ? styles.statusTextPaid : styles.statusTextOpen,
                ]}
              >
                {statusLabel}
              </Text>
            </View>
          </View>

          <View style={styles.amountRow}>
            <View style={styles.flex}>
              <Text style={styles.amountLabel}>{settled ? 'SETTLED' : 'BALANCE DUE'}</Text>
              <Text style={[styles.amountValue, settled ? styles.amountClear : styles.amountDue]}>
                {formatINR(order.remaining_balance)}
              </Text>
            </View>
            <View style={styles.amountSide}>
              <Text style={styles.sideLabel}>Total {formatINR(order.estimated_total)}</Text>
              <Text style={styles.sideLabel}>Paid {formatINR(order.total_received)}</Text>
            </View>
          </View>

          <Text style={styles.deliveryLine}>
            Delivery {order.expected_delivery_date} · Received {formatTime(order.received_at)}
          </Text>
        </View>
      </Card>

      <Card style={styles.card}>
        <Text style={styles.cardTitle}>Clothes</Text>
        {items.map((item, index) => (
          <View key={item.id ?? `item-${index}`} style={styles.lineRow}>
            <Text style={styles.lineLabel}>
              {item.quantity} × {item.item_name}
            </Text>
            <Text style={styles.lineQty}>{item.quantity}</Text>
          </View>
        ))}
      </Card>

      {!isClosed && balance > 0 && !upiUnavailable ? (
        <Card style={styles.card}>
          <Text style={styles.cardTitle}>Collect by UPI</Text>
          <View style={styles.qrWrap}>
            {upiQr.data ? (
              <Image source={{ uri: upiQr.data }} style={styles.qr} accessibilityLabel="UPI payment QR code" />
            ) : (
              <View style={[styles.qr, styles.qrPlaceholder]}>
                {upiQr.isError ? (
                  <Text style={styles.qrError}>QR unavailable. Pull to refresh the order.</Text>
                ) : (
                  <ActivityIndicator color={colors.primary} />
                )}
              </View>
            )}
            <View style={styles.qrSide}>
              <Text style={styles.qrAmount}>{formatINR(order.remaining_balance)}</Text>
              <Text style={styles.qrHint}>
                {!upiLink.data
                  ? 'Preparing QR…'
                  : upiLink.data.source === 'uploaded'
                    ? 'Your own QR · scan with any UPI app'
                    : `Scan with any UPI app · ${upiLink.data.upi_id}`}
              </Text>
              <Button
                label="Open UPI app"
                variant="secondary"
                onPress={() => void openUpiApp()}
                disabled={!upiLink.data?.payload}
              />
            </View>
          </View>
          <Text style={styles.metaText}>
            {upiLink.data?.source === 'uploaded'
              ? 'This is the QR image you uploaded. The customer pays the amount shown; record it below once you see it land.'
              : 'The QR already carries this balance. The customer confirms in their UPI app, then you record the payment below.'}
          </Text>
        </Card>
      ) : null}

      {!isClosed ? (
        <Card style={styles.card}>
          <Text style={styles.cardTitle}>Record payment</Text>
          <Field
            label="Amount (₹)"
            placeholder={balance > 0 ? `Up to ${balance.toFixed(2)}` : '0.00'}
            value={amount}
            onChangeText={(text) => {
              setAmount(text);
              if (amountError) setAmountError(null);
            }}
            error={amountError}
            keyboardType="decimal-pad"
          />
          {quickAmounts.length > 0 ? (
            <View style={styles.quickRow}>
              {quickAmounts.map((value) => (
                <Pressable
                  key={value}
                  onPress={() => {
                    setAmount(value);
                    setAmountError(null);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Fill ${formatINR(value)}`}
                  style={[styles.quickChip, amount === value && styles.quickChipActive]}
                >
                  <Text style={[styles.quickText, amount === value && styles.quickTextActive]}>
                    {Number(value) === balance ? 'Full' : formatINR(value)}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          <View style={styles.methodRow}>
            {(['CASH', 'UPI'] as const).map((option) => (
              <Pressable
                key={option}
                onPress={() => setMethod(option)}
                style={[styles.methodBtn, method === option && styles.methodBtnActive]}
                accessibilityRole="radio"
                accessibilityState={{ selected: method === option }}
              >
                <Text style={[styles.methodText, method === option && styles.methodTextActive]}>{option}</Text>
              </Pressable>
            ))}
          </View>
          <Field
            label="Note (optional)"
            placeholder="e.g. Paid by customer's brother"
            value={note}
            onChangeText={setNote}
            maxLength={200}
            autoCapitalize="sentences"
          />
          <Button
            label="Record payment"
            onPress={() => paymentMutation.mutate()}
            loading={paymentMutation.isPending}
            disabled={paymentMutation.isPending || balance === 0}
          />
          {balance === 0 ? <Text style={styles.metaText}>Balance is settled. Close the order below.</Text> : null}
          <Text style={styles.metaText}>Payments are permanent — no editing or deleting.</Text>
        </Card>
      ) : null}

      <Card style={styles.card}>
        <Text style={styles.cardTitle}>Payments</Text>
        {payments.length === 0 ? (
          <Text style={styles.metaText}>No payments recorded yet.</Text>
        ) : (
          payments.map((payment, index) => (
            <View key={payment.id ?? `payment-${index}`} style={styles.lineRow}>
              <View style={styles.flex}>
                <Text style={styles.lineLabel}>
                  {payment.method} · {formatDayLabel(payment.created_at)} {formatTime(payment.created_at)}
                </Text>
                {payment.note ? <Text style={styles.noteText}>{payment.note}</Text> : null}
              </View>
              <Text style={styles.lineValue}>{formatINR(payment.amount)}</Text>
            </View>
          ))
        )}
      </Card>

      <Button
        label={
          receiptBusy
            ? 'Opening WhatsApp…'
            : order.receipt_sent_at
              ? 'Send receipt again on WhatsApp'
              : 'Send receipt on WhatsApp'
        }
        variant="secondary"
        onPress={() => void sendReceipt()}
        loading={receiptBusy}
        style={styles.spaced}
      />
      <Text style={styles.metaText}>
        {order.receipt_sent_at
          ? `Receipt marked sent ${formatDayLabel(order.receipt_sent_at)} ${formatTime(order.receipt_sent_at)} (your manual confirmation).`
          : 'WhatsApp opens on your phone — you review and send the message yourself.'}
      </Text>

      {!isClosed ? (
        <>
          <Button
            label={settled ? 'Close order' : 'Close order (balance due)'}
            variant={settled ? 'primary' : 'secondary'}
            onPress={() => setConfirmClose(true)}
            disabled={!settled}
            style={styles.spaced}
          />
          {!settled ? <Text style={styles.metaText}>Collect the full balance before closing.</Text> : null}
        </>
      ) : (
        <Card style={styles.closedCard}>
          <Text style={styles.closedTitle}>Order closed</Text>
          <Text style={styles.metaText}>
            {order.closed_at ? `${formatDayLabel(order.closed_at)} at ${formatTime(order.closed_at)}` : ''} · kept in
            history.
          </Text>
        </Card>
      )}

      <ConfirmDialog
        visible={confirmClose}
        title={`Close token ${order.token_display}?`}
        message="Closing is final. The order stays in history and cannot be reopened or edited."
        confirmLabel="Close order"
        busy={closeMutation.isPending}
        onCancel={() => setConfirmClose(false)}
        onConfirm={() => closeMutation.mutate()}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  heroCard: { marginBottom: spacing.md, overflow: 'hidden' },
  heroTop: { backgroundColor: colors.primary },
  heroBody: { padding: spacing.lg, gap: spacing.md },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  customerName: { ...typography.subtitle, color: colors.text },
  customerPhone: { ...typography.body, color: colors.textMuted },
  statusPill: { borderRadius: radius.pill, paddingHorizontal: spacing.md, paddingVertical: 5 },
  statusOpen: { backgroundColor: colors.warningSoft },
  statusPaid: { backgroundColor: colors.successSoft },
  statusClosed: { backgroundColor: colors.background },
  statusText: { fontFamily: fonts.bold, fontSize: 10.5, letterSpacing: 0.8 },
  statusTextOpen: { color: colors.warning },
  statusTextPaid: { color: colors.success },
  statusTextClosed: { color: colors.textMuted },
  amountRow: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.md },
  amountLabel: { ...typography.label, color: colors.textMuted, letterSpacing: 1.2 },
  amountValue: { ...typography.amountLarge },
  amountDue: { color: colors.warning },
  amountClear: { color: colors.success },
  amountSide: { alignItems: 'flex-end', gap: 2 },
  sideLabel: { ...typography.caption, color: colors.textMuted },
  deliveryLine: { ...typography.caption, color: colors.textMuted },
  card: { marginBottom: spacing.md },
  cardTitle: { ...typography.subtitle, color: colors.text, marginBottom: spacing.md },
  lineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
    gap: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  lineLabel: { ...typography.body, color: colors.text },
  lineValue: { fontFamily: fonts.semibold, fontSize: 15, color: colors.text },
  lineQty: { fontFamily: fonts.semibold, fontSize: 15, color: colors.textMuted },
  noteText: { ...typography.caption, color: colors.textMuted, fontStyle: 'italic' },
  qrWrap: { flexDirection: 'row', gap: spacing.lg, alignItems: 'center' },
  qr: { width: 128, height: 128, borderRadius: radius.sm, backgroundColor: colors.white },
  qrPlaceholder: { alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border },
  qrError: { ...typography.caption, color: colors.danger, textAlign: 'center', padding: spacing.sm },
  qrSide: { flex: 1, gap: spacing.sm },
  qrAmount: { ...typography.amount, color: colors.text },
  qrHint: { ...typography.caption, color: colors.textMuted },
  quickRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.md },
  quickChip: {
    minHeight: 44,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    justifyContent: 'center',
  },
  quickChipActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  quickText: { ...typography.label, color: colors.text },
  quickTextActive: { color: colors.primary },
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
  metaText: { ...typography.caption, color: colors.textMuted, marginTop: spacing.sm, textAlign: 'center' },
  spaced: { marginTop: spacing.sm },
  closedCard: { marginTop: spacing.lg, alignItems: 'center' },
  closedTitle: { ...typography.subtitle, color: colors.textMuted },
});
