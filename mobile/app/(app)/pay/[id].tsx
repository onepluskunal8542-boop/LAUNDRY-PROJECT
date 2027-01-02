import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Field } from '@/components/Field';
import { PageHeader } from '@/components/PageHeader';
import { Screen } from '@/components/Screen';
import { Banner, ErrorView, LoadingView } from '@/components/StateViews';
import { colors, fonts, radius, spacing, typography } from '@/constants/theme';
import {
  closeOrder,
  getOrder,
  getReceipt,
  getUpiLink,
  getUpiQrDataUri,
  recordPayment,
} from '@/services/api';
import { asNumber } from '@/utils/safe';
import { PERM, useSession } from '@/hooks/useSession';
import { formatINR } from '@/utils/format';
import { newIdempotencyKey } from '@/utils/idempotency';
import { openWhatsApp } from '@/utils/whatsapp';
import { paymentSchema } from '@/utils/validation';

const QUICK_AMOUNTS = [100, 200, 500, 1000, 2000];

/**
 * Payment window (Part 6).
 *
 * Two options only — CASH and UPI. Nothing is ever marked paid because a method was
 * selected or a QR was displayed: the balance moves only after the API confirms a
 * payment row. Repeated taps reuse one idempotency key, so a double tap cannot create
 * two payments, and a failure keeps the entered amount on screen with the real error.
 */
export default function CollectPaymentScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const orderId = String(id);

  const [method, setMethod] = useState<'CASH' | 'UPI'>('CASH');
  const [cashAmount, setCashAmount] = useState('');
  const [upiAmount, setUpiAmount] = useState('');
  const [reference, setReference] = useState('');
  const [amountError, setAmountError] = useState<string | null>(null);
  const [confirmVerify, setConfirmVerify] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [banner, setBanner] = useState<{ tone: 'success' | 'error' | 'info'; message: string } | null>(null);
  const [shareBusy, setShareBusy] = useState(false);
  const [touchedAmount, setTouchedAmount] = useState(false);
  const session = useSession();
  // Cash is always allowed for shop staff; verifying a UPI transfer is a permission.
  const canVerifyUpi = session.can(PERM.verifyUpi);

  const idempotencyRef = useRef<string | null>(null);

  const orderQuery = useQuery({ queryKey: ['order', orderId], queryFn: () => getOrder(orderId), enabled: Boolean(id) });
  const order = orderQuery.data;
  const balance = order ? asNumber(order.remaining_balance) : 0;
  const isClosed = order?.status === 'CLOSED';

  const refresh = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['order', orderId] });
    void queryClient.invalidateQueries({ queryKey: ['orders'] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  }, [queryClient, orderId]);

  // Pre-fill both amount boxes with the current outstanding until the user edits them.
  useEffect(() => {
    if (!order || touchedAmount) return;
    const full = balance > 0 ? balance.toFixed(2) : '';
    setCashAmount(full);
    setUpiAmount(full);
  }, [order, balance, touchedAmount]);

  const upiLink = useQuery({
    queryKey: ['upi-link', orderId],
    queryFn: () => getUpiLink(orderId),
    enabled: Boolean(order) && !isClosed && balance > 0 && method === 'UPI',
    retry: false,
    staleTime: 30_000,
  });

  const upiQr = useQuery({
    queryKey: ['upi-qr', orderId, order?.remaining_balance],
    queryFn: () => getUpiQrDataUri(orderId),
    enabled: Boolean(order) && !isClosed && balance > 0 && method === 'UPI' && Boolean(upiLink.data),
    retry: false,
    staleTime: 0,
  });

  const upiNotConfigured = upiLink.isError && (upiLink.error as Error)?.message?.toLowerCase().includes('upi');

  const submit = useCallback(
    async (kind: 'CASH' | 'UPI') => {
      const raw = kind === 'CASH' ? cashAmount : upiAmount;
      const parsed = paymentSchema.safeParse({ amount: raw });
      if (!parsed.success) {
        setAmountError(parsed.error.issues[0]?.message ?? 'Enter a valid amount.');
        throw new Error('VALIDATION');
      }
      const value = Number(raw);
      if (Number.isFinite(value) && value > balance) {
        setAmountError(`Cannot exceed the outstanding balance of ${formatINR(String(balance))}.`);
        throw new Error('VALIDATION');
      }
      setAmountError(null);
      // One key per attempt: a retried request can never double-charge the customer.
      const key = idempotencyRef.current ?? newIdempotencyKey('pay');
      idempotencyRef.current = key;
      const result = await recordPayment(
        orderId,
        value.toFixed(2),
        kind,
        key,
        kind === 'UPI' ? reference.trim() || null : null,
        kind === 'UPI' ? reference.trim() || null : null,
      );
      idempotencyRef.current = null;
      return result;
    },
    [cashAmount, upiAmount, balance, orderId, reference],
  );

  const paymentMutation = useMutation({
    mutationFn: (kind: 'CASH' | 'UPI') => submit(kind),
    onSuccess: (updated) => {
      setConfirmVerify(false);
      setTouchedAmount(false);
      setReference('');
      setAmountError(null);
      setBanner({
        tone: 'success',
        message:
          asNumber(updated.remaining_balance) === 0
            ? `Payment recorded. This order is fully paid — close it and share the delivery confirmation.`
            : `Payment recorded. Outstanding is now ${formatINR(updated.remaining_balance)}.`,
      });
      refresh();
    },
    onError: (error: Error) => {
      setConfirmVerify(false);
      if (error.message === 'VALIDATION') return;
      setBanner({ tone: 'error', message: error.message });
    },
  });

  const closeMutation = useMutation({
    mutationFn: () => closeOrder(orderId),
    onSuccess: () => {
      setConfirmClose(false);
      setBanner({ tone: 'success', message: 'Order closed. You can now share the delivery confirmation.' });
      refresh();
    },
    onError: (error: Error) => {
      setConfirmClose(false);
      setBanner({ tone: 'error', message: error.message });
    },
  });

  const shareDelivery = useCallback(async () => {
    setShareBusy(true);
    try {
      const receipt = await getReceipt(orderId, 'delivery');
      const result = await openWhatsApp(receipt.wa_url);
      if (!result.ok) {
        setBanner({ tone: 'error', message: result.message ?? 'WhatsApp could not be opened.' });
        return;
      }
      setBanner({ tone: 'info', message: 'WhatsApp opened with the delivery confirmation. Send it yourself.' });
    } catch (error) {
      setBanner({
        tone: 'error',
        message: error instanceof Error ? error.message : 'Could not prepare the confirmation.',
      });
    } finally {
      setShareBusy(false);
    }
  }, [orderId]);

  const quickAmounts = useMemo(() => {
    const chips = new Set<string>();
    if (balance > 0) chips.add(balance.toFixed(2));
    for (const value of QUICK_AMOUNTS) if (value < balance) chips.add(value.toFixed(2));
    return Array.from(chips).slice(0, 4);
  }, [balance]);

  if (orderQuery.isLoading) {
    return (
      <Screen>
        <LoadingView label="Opening payment…" />
      </Screen>
    );
  }

  if (orderQuery.isError || !order) {
    return (
      <Screen>
        <PageHeader title="Collect payment" onBack={() => router.back()} />
        <ErrorView
          message={orderQuery.error instanceof Error ? orderQuery.error.message : 'Order could not be loaded.'}
          onRetry={() => void orderQuery.refetch()}
        />
      </Screen>
    );
  }

  const settled = balance === 0;
  const amount = method === 'CASH' ? cashAmount : upiAmount;
  const setAmount = (text: string) => {
    setTouchedAmount(true);
    if (method === 'CASH') setCashAmount(text);
    else setUpiAmount(text);
    if (amountError) setAmountError(null);
  };

  return (
    <Screen>
      <PageHeader title="Collect payment" subtitle={`Token ${order.token_display}`} onBack={() => router.back()} />

      {banner ? <Banner tone={banner.tone} message={banner.message} onDismiss={() => setBanner(null)} /> : null}

      <Card style={styles.summary}>
        <Text style={styles.customer} numberOfLines={1}>
          {order.customer.full_name}
        </Text>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Token</Text>
          <Text style={styles.summaryValue}>#{order.token_display}</Text>
        </View>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Total order amount</Text>
          <Text style={styles.summaryValue}>{formatINR(order.estimated_total)}</Text>
        </View>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Previously received</Text>
          <Text style={styles.summaryValue}>{formatINR(order.total_received)}</Text>
        </View>
        <View style={[styles.outstandingBox, settled ? styles.outstandingBoxClear : null]}>
          <Text style={[styles.outstandingLabel, settled ? styles.outstandingLabelClear : null]}>OUTSTANDING</Text>
          <Text style={[styles.outstandingValue, settled ? styles.outstandingClear : null]}>
            {formatINR(order.remaining_balance)}
          </Text>
        </View>
      </Card>

      {settled ? (
        <>
          <Card style={styles.settledCard}>
            <Text style={styles.settledTitle}>{isClosed ? 'Order closed' : 'Nothing left to collect'}</Text>
            <Text style={styles.metaText}>
              {isClosed
                ? 'This order is fully paid and closed. Share the delivery confirmation below.'
                : 'This order is fully paid. Close it to mark it delivered, then share the confirmation.'}
            </Text>
          </Card>
          {!isClosed ? (
            <Button label="Close order & mark as delivered" onPress={() => setConfirmClose(true)} size="large" />
          ) : null}
        </>
      ) : (
        <>
          <View style={styles.methodRow}>
            <Pressable
              onPress={() => setMethod('CASH')}
              accessibilityRole="radio"
              accessibilityState={{ selected: method === 'CASH' }}
              style={[styles.methodTile, method === 'CASH' && styles.methodTileActive]}
            >
              <Text style={[styles.methodTitle, method === 'CASH' && styles.methodTitleActive]}>CASH</Text>
              <Text style={[styles.methodHint, method === 'CASH' && styles.methodHintActive]}>Notes / coins</Text>
            </Pressable>
            <Pressable
              onPress={() => setMethod('UPI')}
              accessibilityRole="radio"
              accessibilityState={{ selected: method === 'UPI' }}
              style={[styles.methodTile, method === 'UPI' && styles.methodTileActive]}
            >
              <Text style={[styles.methodTitle, method === 'UPI' && styles.methodTitleActive]}>UPI</Text>
              <Text style={[styles.methodHint, method === 'UPI' && styles.methodHintActive]}>Scan &amp; verify</Text>
            </Pressable>
          </View>

          {method === 'CASH' ? (
            <Card style={styles.card}>
              <Text style={styles.cardTitle}>Payment method: CASH</Text>
              <Text style={styles.metaText}>
                Cash is recorded only when you press the button below — selecting CASH records nothing.
              </Text>
              <Field
                label="Amount to be collected (₹)"
                placeholder="0.00"
                value={cashAmount}
                onChangeText={setAmount}
                error={amountError}
                keyboardType="decimal-pad"
              />
              <View style={styles.quickRow}>
                {quickAmounts.map((value) => (
                  <Pressable
                    key={value}
                    onPress={() => {
                      setTouchedAmount(true);
                      setCashAmount(value);
                      setAmountError(null);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Fill ${formatINR(value)}`}
                    style={[styles.quickChip, cashAmount === value && styles.quickChipActive]}
                  >
                    <Text style={[styles.quickText, cashAmount === value && styles.quickTextActive]}>
                      {Number(value) === balance ? 'Full balance' : formatINR(value)}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <View style={styles.balanceLine}>
                <Text style={styles.summaryLabel}>Current outstanding balance</Text>
                <Text style={styles.balanceValue}>{formatINR(order.remaining_balance)}</Text>
              </View>
              <Button
                label="CONFIRM CASH RECEIVED"
                onPress={() => paymentMutation.mutate('CASH')}
                loading={paymentMutation.isPending && method === 'CASH'}
                disabled={paymentMutation.isPending}
                size="large"
                style={styles.spaced}
              />
            </Card>
          ) : (
            <Card style={styles.card}>
              <Text style={styles.cardTitle}>Payment method: UPI</Text>
              {upiNotConfigured ? (
                <View style={styles.qrMissing}>
                  <Text style={styles.qrMissingText}>
                    UPI QR code has not been configured. Please contact the shop owner.
                  </Text>
                </View>
              ) : (
                <>
                  <View style={styles.qrFrame}>
                    {upiQr.data ? (
                      <Image
                        source={{ uri: upiQr.data }}
                        style={styles.qrImage}
                        resizeMode="contain"
                        accessibilityLabel="UPI payment QR code"
                      />
                    ) : (
                      <View style={styles.qrLoading}>
                        {upiQr.isError || upiLink.isError ? (
                          <Text style={styles.qrError}>Could not load the QR. Check your internet and try again.</Text>
                        ) : (
                          <ActivityIndicator color={colors.primary} />
                        )}
                      </View>
                    )}
                  </View>
                  <Text style={styles.qrAmount}>{formatINR(order.remaining_balance)}</Text>
                  <Text style={styles.qrInstruction}>SCAN THE QR CODE TO COMPLETE YOUR PAYMENT</Text>
                  <Text style={styles.metaText}>
                    After completing the payment, please show the payment confirmation to the shop staff.
                  </Text>
                  <Text style={styles.qrSource}>
                    {upiLink.data?.source === 'uploaded'
                      ? "This is your shop's own UPI QR."
                      : upiLink.data?.upi_id
                        ? `UPI ID ${upiLink.data.upi_id} · QR carries this balance`
                        : 'Preparing QR…'}
                  </Text>
                </>
              )}

              <Field
                label="Amount received (₹)"
                placeholder="0.00"
                value={upiAmount}
                onChangeText={setAmount}
                error={amountError}
                keyboardType="decimal-pad"
              />
              <Field
                label="UPI reference / last 4 digits (optional)"
                placeholder="e.g. 4821"
                value={reference}
                onChangeText={setReference}
                maxLength={60}
                autoCapitalize="none"
              />
              <Button
                label="VERIFY PAYMENT RECEIVED"
                onPress={() => setConfirmVerify(true)}
                disabled={paymentMutation.isPending || upiNotConfigured || !canVerifyUpi}
                size="large"
                style={styles.spaced}
              />
              <Text style={styles.metaText}>
                {canVerifyUpi
                  ? 'Only press this after you have seen the money in your UPI app. Showing the QR never marks the order paid.'
                  : 'Your account is not allowed to verify UPI payments. Ask the owner, or record this as CASH.'}
              </Text>
            </Card>
          )}
        </>
      )}

      {isClosed ? (
        <Card style={styles.settledCard}>
          <Button
            label="Share delivery confirmation on WhatsApp"
            variant="secondary"
            onPress={() => void shareDelivery()}
            loading={shareBusy}
          />
        </Card>
      ) : null}

      <ConfirmDialog
        visible={confirmVerify}
        title="Confirm UPI payment received?"
        message={`Record ${formatINR(upiAmount || '0')} as received by UPI for token ${order.token_display}? This can only be checked in your own UPI app, and payments cannot be deleted.`}
        confirmLabel="Yes, payment received"
        busy={paymentMutation.isPending}
        onCancel={() => setConfirmVerify(false)}
        onConfirm={() => paymentMutation.mutate('UPI')}
      />

      <ConfirmDialog
        visible={confirmClose}
        title={`Close token ${order.token_display}?`}
        message="Closing is final. The order stays in history with all its payments and cannot be reopened."
        confirmLabel="Close order"
        busy={closeMutation.isPending}
        onCancel={() => setConfirmClose(false)}
        onConfirm={() => closeMutation.mutate()}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  summary: { marginBottom: spacing.md },
  customer: { ...typography.subtitle, color: colors.text, marginBottom: spacing.md },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 5,
  },
  summaryLabel: { ...typography.caption, color: colors.textMuted },
  summaryValue: { fontFamily: fonts.semibold, fontSize: 15, color: colors.text },
  outstandingBox: {
    marginTop: spacing.md,
    backgroundColor: colors.warningSoft,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    gap: 2,
  },
  outstandingBoxClear: { backgroundColor: colors.successSoft },
  outstandingLabel: { ...typography.label, color: colors.warning, letterSpacing: 1.4 },
  outstandingLabelClear: { color: colors.success },
  outstandingValue: { ...typography.amountLarge, color: colors.warning },
  outstandingClear: { color: colors.success },
  methodRow: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.md },
  methodTile: {
    flex: 1,
    minHeight: 84,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  methodTileActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  methodTitle: { fontFamily: fonts.bold, fontSize: 20, letterSpacing: 1.6, color: colors.text },
  methodTitleActive: { color: colors.white },
  methodHint: { ...typography.caption, color: colors.textMuted },
  methodHintActive: { color: colors.primarySoft },
  card: { marginBottom: spacing.md },
  cardTitle: { ...typography.subtitle, color: colors.text, marginBottom: spacing.sm },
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
  balanceLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    paddingTop: spacing.md,
  },
  balanceValue: { ...typography.amount, color: colors.text },
  qrFrame: {
    alignSelf: 'center',
    width: 288,
    height: 288,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qrImage: { width: '100%', height: '100%' },
  qrLoading: { alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  qrError: { ...typography.caption, color: colors.danger, textAlign: 'center' },
  qrMissing: {
    borderRadius: radius.md,
    backgroundColor: colors.dangerSoft,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  qrMissingText: { ...typography.body, color: colors.danger, textAlign: 'center' },
  qrAmount: { ...typography.amountLarge, color: colors.text, textAlign: 'center', marginTop: spacing.md },
  qrInstruction: {
    ...typography.label,
    color: colors.primary,
    textAlign: 'center',
    letterSpacing: 1,
    marginTop: spacing.xs,
    marginBottom: spacing.xs,
  },
  qrSource: { ...typography.caption, color: colors.textMuted, textAlign: 'center', marginTop: spacing.sm },
  settledCard: { marginBottom: spacing.md, alignItems: 'center' },
  settledTitle: { ...typography.subtitle, color: colors.text, marginBottom: spacing.xs },
  metaText: {
    ...typography.caption,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: spacing.sm,
    marginBottom: spacing.sm,
  },
  spaced: { marginTop: spacing.sm },
});
