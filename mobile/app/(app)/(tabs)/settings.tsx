import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Constants from 'expo-constants';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { DiagnosticsCard } from '@/components/DiagnosticsCard';
import { Field } from '@/components/Field';
import { UpiQrCard } from '@/components/UpiQrCard';
import { Screen } from '@/components/Screen';
import { Banner, ErrorView, LoadingView } from '@/components/StateViews';
import { colors, spacing, typography } from '@/constants/theme';
import { useAuth } from '@/hooks/useAuth';
import { getMe, updateSettings } from '@/services/api';
import { settingsSchema } from '@/utils/validation';

export default function SettingsScreen() {
  const queryClient = useQueryClient();
  const { email, signOut } = useAuth();
  const me = useQuery({ queryKey: ['me'], queryFn: getMe });

  const [shopName, setShopName] = useState('');
  const [receiptHeader, setReceiptHeader] = useState('');
  const [receiptFooter, setReceiptFooter] = useState('');
  const [upiId, setUpiId] = useState('');
  const [businessContact, setBusinessContact] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);
  const [confirmSignOut, setConfirmSignOut] = useState(false);

  useEffect(() => {
    if (!me.data) return;
    setShopName(me.data.shop.name);
    setReceiptHeader(me.data.settings.receipt_header);
    setReceiptFooter(me.data.settings.receipt_footer);
    setUpiId(me.data.settings.upi_id ?? '');
    setBusinessContact(me.data.shop.business_contact ?? '');
  }, [me.data]);

  const mutation = useMutation({
    mutationFn: async () => {
      const parsed = settingsSchema.safeParse({ shopName, businessContact, receiptHeader, receiptFooter, upiId });
      if (!parsed.success) {
        const fieldErrors: Record<string, string> = {};
        for (const issue of parsed.error.issues) fieldErrors[String(issue.path[0])] = issue.message;
        setErrors(fieldErrors);
        throw new Error('VALIDATION');
      }
      setErrors({});
      return updateSettings({
        shop_name: shopName.trim(),
        business_contact: businessContact.trim(),
        receipt_header: receiptHeader.trim(),
        receipt_footer: receiptFooter.trim(),
        upi_id: upiId.trim(),
      });
    },
    onSuccess: () => {
      setBanner({ tone: 'success', message: 'Saved. New orders and receipts use these values.' });
      void queryClient.invalidateQueries({ queryKey: ['me'] });
    },
    onError: (error: Error) => {
      if (error.message === 'VALIDATION') return;
      setBanner({ tone: 'error', message: error.message });
    },
  });

  return (
    <Screen>
      <Text style={styles.title}>Settings</Text>
      <Text style={styles.subtitle}>Shop identity, receipts and UPI collection.</Text>

      {me.isLoading ? <LoadingView label="Loading settings…" /> : null}
      {me.isError ? (
        <ErrorView
          message={me.error instanceof Error ? me.error.message : 'Settings could not be loaded.'}
          onRetry={() => void me.refetch()}
        />
      ) : null}

      {banner ? <Banner tone={banner.tone} message={banner.message} onDismiss={() => setBanner(null)} /> : null}

      {me.data ? (
        <>
          <Card style={styles.card}>
            <Text style={styles.cardTitle}>Shop</Text>
            <Field
              label="Shop name"
              value={shopName}
              onChangeText={setShopName}
              error={errors.shopName}
              placeholder="Shivaay Laundry & Dry Cleaners"
              editable={!mutation.isPending}
            />
            <Field
              label="Shop phone / address (last line of WhatsApp messages)"
              value={businessContact}
              onChangeText={setBusinessContact}
              error={errors.businessContact}
              placeholder="+91 98765 43210 · Civil Lines, Kanpur"
              editable={!mutation.isPending}
              hint="Leave empty and the receipt footer is used instead."
            />
            <Text style={styles.helper}>
              {me.data.shop.slug} · {me.data.shop.currency} · {me.data.shop.timezone}
            </Text>
          </Card>

          <Card style={styles.card}>
            <Text style={styles.cardTitle}>Payments</Text>
            <Field
              label="UPI ID (for the QR code)"
              value={upiId}
              onChangeText={setUpiId}
              error={errors.upiId}
              placeholder="shivaay@upi"
              editable={!mutation.isPending}
              autoCapitalize="none"
              hint="Used to build a per-order QR with the exact balance. Optional if you upload your own QR below."
            />
          </Card>

          <UpiQrCard settings={me.data.settings} />

          <Card style={styles.card}>
            <Text style={styles.cardTitle}>Receipt branding</Text>
            <Field
              label="Receipt header"
              value={receiptHeader}
              onChangeText={setReceiptHeader}
              error={errors.receiptHeader}
              placeholder="Shivaay Laundry & Dry Cleaners"
              editable={!mutation.isPending}
              multiline
            />
            <Field
              label="Receipt footer"
              value={receiptFooter}
              onChangeText={setReceiptFooter}
              error={errors.receiptFooter}
              placeholder="Thank you! Please bring this token."
              editable={!mutation.isPending}
              multiline
            />
          </Card>

          <Button
            label="Save settings"
            onPress={() => mutation.mutate()}
            loading={mutation.isPending}
            size="large"
          />

          <Card style={styles.card}>
            <Text style={styles.cardTitle}>Account</Text>
            <Text style={styles.helper}>Signed in as {email ?? 'owner'}</Text>
            <Button label="Sign out" variant="secondary" onPress={() => setConfirmSignOut(true)} />
          </Card>

          <DiagnosticsCard />

          <View style={styles.about}>
            <Text style={styles.aboutText}>LaundryDesk {Constants.expoConfig?.version ?? ''}</Text>
            <Text style={styles.aboutText}>Every order is stored in the cloud and kept forever.</Text>
          </View>
        </>
      ) : null}

      <ConfirmDialog
        visible={confirmSignOut}
        title="Sign out?"
        message="You will need your email and password to sign in again. No orders are affected."
        confirmLabel="Sign out"
        tone="danger"
        onCancel={() => setConfirmSignOut(false)}
        onConfirm={() => {
          setConfirmSignOut(false);
          void signOut();
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { ...typography.display, color: colors.text },
  subtitle: { ...typography.body, color: colors.textMuted, marginBottom: spacing.lg },
  card: { marginBottom: spacing.lg, gap: spacing.sm },
  cardTitle: { ...typography.subtitle, color: colors.text, marginBottom: spacing.sm },
  helper: { ...typography.caption, color: colors.textMuted },
  about: { alignItems: 'center', gap: 2, marginTop: spacing.xl },
  aboutText: { ...typography.caption, color: colors.textMuted, textAlign: 'center' },
});
