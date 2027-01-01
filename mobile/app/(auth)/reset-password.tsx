import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { router } from 'expo-router';
import { resetPasswordSchema, type ResetPasswordForm } from '@/utils/validation';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { Screen } from '@/components/Screen';
import { colors, radius, spacing, typography } from '@/constants/theme';
import { useAuth } from '@/hooks/useAuth';

export default function ResetPasswordScreen() {
  const { resetPassword } = useAuth();
  const [sent, setSent] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordForm>({ resolver: zodResolver(resetPasswordSchema), defaultValues: { email: '' } });

  const onSubmit = async ({ email }: ResetPasswordForm) => {
    setServerError(null);
    try {
      await resetPassword(email);
      setSent(true);
    } catch (error) {
      setServerError(error instanceof Error ? error.message : 'Unable to send reset link.');
    }
  };

  return (
    <Screen centered>
      <View style={styles.card}>
        <Text style={styles.heading}>Reset password</Text>
        <Text style={styles.description}>
          Enter your owner email address. We will send a password reset link if an account exists.
        </Text>
        {sent ? (
          <View style={styles.success}>
            <Text style={styles.successText}>Reset link sent. Check your email inbox.</Text>
          </View>
        ) : (
          <>
            <Field
              label="Email"
              control={control}
              name="email"
              error={errors.email?.message}
              keyboardType="email-address"
              textContentType="emailAddress"
              autoComplete="email"
              placeholder="owner@example.com"
              editable={!isSubmitting}
            />
            {serverError ? (
              <View style={styles.alert}>
                <Text style={styles.alertText}>{serverError}</Text>
              </View>
            ) : null}
            <Button label="Send reset link" onPress={handleSubmit(onSubmit)} loading={isSubmitting} />
          </>
        )}
        <Button label="Back to sign in" variant="ghost" onPress={() => router.replace('/(auth)/login')} style={styles.back} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.xl,
    borderWidth: 1,
    borderColor: colors.border,
  },
  heading: { ...typography.title, color: colors.text, marginBottom: spacing.sm },
  description: { ...typography.body, color: colors.textMuted, marginBottom: spacing.lg },
  alert: { backgroundColor: colors.dangerSoft, borderRadius: radius.sm, padding: spacing.md, marginBottom: spacing.lg },
  alertText: { ...typography.caption, color: colors.danger },
  success: { backgroundColor: colors.successSoft, borderRadius: radius.sm, padding: spacing.md, marginBottom: spacing.lg },
  successText: { ...typography.body, color: colors.success },
  back: { marginTop: spacing.md },
});
