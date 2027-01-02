import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { Screen } from '@/components/Screen';
import { ErrorView, LoadingView } from '@/components/StateViews';
import { colors, radius, spacing, typography } from '@/constants/theme';
import { getMe, updateSettings } from '@/services/api';
import { settingsSchema } from '@/utils/validation';

export default function SettingsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const me = useQuery({ queryKey: ['me'], queryFn: getMe });

  const [shopName, setShopName] = useState('');
  const [receiptHeader, setReceiptHeader] = useState('');
  const [receiptFooter, setReceiptFooter] = useState('');
  const [upiId, setUpiId] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [bannerTone, setBannerTone] = useState<'info' | 'error'>('info');

  useEffect(() => {
    if (!me.data) return;
    setShopName(me.data.shop.name);
    setReceiptHeader(me.data.settings.receipt_header);
    setReceiptFooter(me.data.settings.receipt_footer);
    setUpiId(me.data.settings.upi_id ?? '');
  }, [me.data]);

  const mutation = useMutation({
    mutationFn: async () => {
      const parsed = settingsSchema.safeParse({ shopName, receiptHeader, receiptFooter, upiId });
      if (!parsed.success) {
        const fieldErrors: Record<string, string> = {};
        for (const issue of parsed.error.issues) fieldErrors[String(issue.path[0])] = issue.message;
        setErrors(fieldErrors);
        throw new Error('VALIDATION');
      }
      setErrors({});
      return updateSettings({
        shop_name: shopName.trim(),
        receipt_header: receiptHeader.trim(),
        receipt_footer: receiptFooter.trim(),
        upi_id: upiId.trim(),
      });
    },
    onSuccess: () => {
      setBannerTone('info');
      setBanner('Settings saved. New receipts use these values.');
      void queryClient.invalidateQueries({ queryKey: ['me'] });
    },
    onError: (error: Error) => {
      if (error.message === 'VALIDATION') return;
      setBannerTone('error');
      setBanner(error.message);
    },
  });

  return (
    <Screen>
      <View style={styles.header}>
        <Button label="Back" variant="ghost" onPress={() => router.back()} />
        <Text style={styles.title}>Shop settings</Text>
        <View style={styles.headerSpacer} />
      </View>

      {me.isLoading ? <LoadingView label="Loading settings…" /> : null}
      {me.isError ? (
        <ErrorView
          message={me.error instanceof Error ? me.error.message : 'Settings could not be loaded.'}
          onRetry={() => void me.refetch()}
        />
      ) : null}

      {banner ? (
        <View style={[styles.banner, bannerTone === 'error' ? styles.bannerError : styles.bannerInfo]}>
          <Text style={[styles.bannerText, bannerTone === 'error' ? styles.bannerTextError : styles.bannerTextInfo]}>{banner}</Text>
        </View>
      ) : null}

      {me.data ? (
        <>
          <Field label="Shop name" value={shopName} onChangeText={setShopName} error={errors.shopName} autoCapitalize="words" />
          <Field
            label="Receipt header (WhatsApp message top line)"
            value={receiptHeader}
            onChangeText={setReceiptHeader}
            error={errors.receiptHeader}
            autoCapitalize="characters"
          />
          <Field
            label="Receipt footer"
            value={receiptFooter}
            onChangeText={setReceiptFooter}
            error={errors.receiptFooter}
            autoCapitalize="sentences"
            multiline
          />
          <Field
            label="UPI ID (shown to the owner for reference)"
            value={upiId}
            onChangeText={setUpiId}
            error={errors.upiId}
            placeholder="shop@upi"
          />

          <Button
            label={mutation.isPending ? 'Saving…' : 'Save settings'}
            onPress={() => mutation.mutate()}
            loading={mutation.isPending}
            disabled={mutation.isPending}
          />

          <View style={styles.infoCard}>
            <Text style={styles.infoTitle}>Not configurable yet</Text>
            <Text style={styles.infoText}>
              Token numbering range, UPI QR image upload and currency are fixed for v1. UPI payments are confirmed manually by
              you — LaundryDesk never talks to a payment gateway.
            </Text>
            <Text style={styles.infoText}>Shop ID: {me.data.shop.id}</Text>
            <Text style={styles.infoText}>Timezone: {me.data.shop.timezone} · Currency: {me.data.shop.currency}</Text>
          </View>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.lg },
  title: { ...typography.title, color: colors.text },
  headerSpacer: { width: 60 },
  banner: { borderRadius: radius.md, padding: spacing.md, marginBottom: spacing.md },
  bannerInfo: { backgroundColor: colors.successSoft },
  bannerError: { backgroundColor: colors.dangerSoft },
  bannerText: { ...typography.body },
  bannerTextInfo: { color: colors.success },
  bannerTextError: { color: colors.danger },
  infoCard: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.md,
    padding: spacing.md,
    marginTop: spacing.lg,
    gap: spacing.xs,
  },
  infoTitle: { ...typography.subtitle, color: colors.text, marginBottom: spacing.xs },
  infoText: { ...typography.caption, color: colors.textMuted },
});
