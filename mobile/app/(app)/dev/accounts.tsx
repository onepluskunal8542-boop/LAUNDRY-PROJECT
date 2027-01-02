import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Field } from '@/components/Field';
import { PageHeader } from '@/components/PageHeader';
import { Screen } from '@/components/Screen';
import { Banner, LoadingView } from '@/components/StateViews';
import { colors, fonts, radius, spacing, typography } from '@/constants/theme';
import { createDevAccount, getDevAccounts, getDevOverview, updateDevAccount } from '@/services/api';
import { asArray } from '@/utils/safe';

type NewRole = 'employee' | 'owner' | 'developer';

/** Developer → Accounts: every login on the platform, with provisioning and suspension. */
export default function DevAccountsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const accounts = useQuery({ queryKey: ['dev-accounts'], queryFn: getDevAccounts });
  const overview = useQuery({ queryKey: ['dev-overview'], queryFn: getDevOverview });

  const [showForm, setShowForm] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<NewRole>('employee');
  const [shopId, setShopId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ tone: 'success' | 'error' | 'info'; message: string } | null>(null);
  const [pendingAction, setPendingAction] = useState<{ userId: string; status: 'active' | 'suspended'; email: string } | null>(
    null,
  );

  const businesses = asArray<NonNullable<typeof overview.data>['businesses'][number]>(overview.data?.businesses);
  const effectiveShopId = shopId ?? businesses[0]?.shop_id ?? null;

  const items = asMemo(accounts.data?.items);

  const createAccount = useMutation({
    mutationFn: () =>
      createDevAccount({
        email: email.trim(),
        password,
        role,
        shop_id: role === 'developer' ? null : effectiveShopId,
        display_name: displayName.trim() || null,
      }),
    onSuccess: (result) => {
      setBanner({
        tone: 'success',
        message: `${result.email} created as ${result.role} (${result.provisioning}). They can sign in now.`,
      });
      setEmail('');
      setPassword('');
      setDisplayName('');
      setShowForm(false);
      void queryClient.invalidateQueries({ queryKey: ['dev-accounts'] });
      void queryClient.invalidateQueries({ queryKey: ['dev-overview'] });
    },
    onError: (error: Error) => setBanner({ tone: 'error', message: error.message }),
  });

  const changeStatus = useMutation({
    mutationFn: (input: { userId: string; status: 'active' | 'suspended' }) =>
      updateDevAccount(input.userId, { status: input.status }),
    onSuccess: () => {
      setPendingAction(null);
      setBanner({ tone: 'success', message: 'Account updated. The change applies on their next request.' });
      void queryClient.invalidateQueries({ queryKey: ['dev-accounts'] });
    },
    onError: (error: Error) => {
      setPendingAction(null);
      setBanner({ tone: 'error', message: error.message });
    },
  });

  return (
    <Screen>
      <PageHeader title="Accounts" subtitle="Owner, employee and developer logins" onBack={() => router.back()} />

      {banner ? <Banner tone={banner.tone} message={banner.message} onDismiss={() => setBanner(null)} /> : null}

      <Button
        label={showForm ? 'Close form' : 'Create account'}
        variant={showForm ? 'secondary' : 'primary'}
        onPress={() => setShowForm((value) => !value)}
        size="large"
      />

      {showForm ? (
        <Card style={styles.card}>
          <Text style={styles.cardTitle}>New login</Text>
          <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
          <Field
            label="Temporary password (min 8 characters)"
            value={password}
            onChangeText={setPassword}
            autoCapitalize="none"
            hint="Give this to the person and ask them to reset it in the app."
          />
          <Field label="Name shown in the app (optional)" value={displayName} onChangeText={setDisplayName} />

          <Text style={styles.label}>Role</Text>
          <View style={styles.roleRow}>
            {(['employee', 'owner', 'developer'] as NewRole[]).map((option) => (
              <Pressable
                key={option}
                onPress={() => setRole(option)}
                accessibilityRole="radio"
                accessibilityState={{ selected: role === option }}
                style={[styles.chip, role === option && styles.chipActive]}
              >
                <Text style={[styles.chipText, role === option && styles.chipTextActive]}>{option}</Text>
              </Pressable>
            ))}
          </View>

          {role !== 'developer' ? (
            <>
              <Text style={styles.label}>Business</Text>
              <View style={styles.roleRow}>
                {businesses.map((business) => (
                  <Pressable
                    key={business.shop_id}
                    onPress={() => setShopId(business.shop_id)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: effectiveShopId === business.shop_id }}
                    style={[styles.chip, effectiveShopId === business.shop_id && styles.chipActive]}
                  >
                    <Text
                      style={[styles.chipText, effectiveShopId === business.shop_id && styles.chipTextActive]}
                      numberOfLines={1}
                    >
                      {business.name}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </>
          ) : null}

          <Button
            label="Create login"
            onPress={() => createAccount.mutate()}
            loading={createAccount.isPending}
            disabled={!email.trim() || password.length < 8 || (role !== 'developer' && !effectiveShopId)}
            style={styles.spaced}
          />
          <Text style={styles.helper}>
            Public sign-up stays off. This creates the account in Supabase Auth and links it to the chosen business.
          </Text>
        </Card>
      ) : null}

      <Text style={styles.sectionTitle}>All accounts</Text>
      {accounts.isLoading ? <LoadingView label="Loading accounts…" /> : null}
      {items.map((account) => (
        <Card key={account.user_id} style={styles.card}>
          <View style={styles.accountTop}>
            <View style={styles.flex}>
              <Text style={styles.accountEmail} numberOfLines={1}>
                {account.email ?? account.user_id.slice(0, 8)}
              </Text>
              <Text style={styles.helper}>
                {account.role}
                {account.shop_name ? ` · ${account.shop_name}` : ' · platform'}
                {account.display_name ? ` · ${account.display_name}` : ''}
              </Text>
            </View>
            <View
              style={[styles.pill, account.status === 'active' ? styles.pillActive : styles.pillSuspended]}
            >
              <Text
                style={[styles.pillText, account.status === 'active' ? styles.pillTextActive : styles.pillTextSuspended]}
              >
                {account.status.toUpperCase()}
              </Text>
            </View>
          </View>
          {account.role !== 'developer' ? (
            <Button
              label={account.status === 'active' ? 'Suspend access' : 'Reactivate access'}
              variant="secondary"
              onPress={() =>
                setPendingAction({
                  userId: account.user_id,
                  status: account.status === 'active' ? 'suspended' : 'active',
                  email: account.email ?? account.user_id.slice(0, 8),
                })
              }
            />
          ) : (
            <Text style={styles.helper}>Developer accounts are managed out of band.</Text>
          )}
        </Card>
      ))}

      <ConfirmDialog
        visible={Boolean(pendingAction)}
        title={pendingAction?.status === 'suspended' ? 'Suspend this account?' : 'Reactivate this account?'}
        message={
          pendingAction?.status === 'suspended'
            ? `${pendingAction?.email} will be blocked immediately on their next request. Records stay intact.`
            : `${pendingAction?.email} will be able to sign in and work again.`
        }
        confirmLabel={pendingAction?.status === 'suspended' ? 'Suspend' : 'Reactivate'}
        tone={pendingAction?.status === 'suspended' ? 'danger' : 'primary'}
        busy={changeStatus.isPending}
        onCancel={() => setPendingAction(null)}
        onConfirm={() =>
          pendingAction && changeStatus.mutate({ userId: pendingAction.userId, status: pendingAction.status })
        }
      />
    </Screen>
  );
}

function asMemo<T>(value: T[] | undefined): T[] {
  return Array.isArray(value) ? value : [];
}

const styles = StyleSheet.create({
  card: { marginTop: spacing.md, gap: spacing.sm },
  cardTitle: { ...typography.subtitle, color: colors.text },
  label: { ...typography.label, color: colors.textMuted, marginTop: spacing.sm },
  roleRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    minHeight: 44,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    justifyContent: 'center',
    maxWidth: '100%',
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { ...typography.label, color: colors.text },
  chipTextActive: { color: colors.white },
  accountTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  accountEmail: { fontFamily: fonts.semibold, fontSize: 15, color: colors.text },
  flex: { flex: 1 },
  pill: { borderRadius: radius.pill, paddingHorizontal: spacing.md, paddingVertical: 4 },
  pillActive: { backgroundColor: colors.successSoft },
  pillSuspended: { backgroundColor: colors.dangerSoft },
  pillText: { fontFamily: fonts.bold, fontSize: 10, letterSpacing: 0.8 },
  pillTextActive: { color: colors.success },
  pillTextSuspended: { color: colors.danger },
  sectionTitle: {
    ...typography.label,
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 1.2,
    marginTop: spacing.xl,
  },
  helper: { ...typography.caption, color: colors.textMuted },
  spaced: { marginTop: spacing.sm },
});
