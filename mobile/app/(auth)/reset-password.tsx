import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { router } from 'expo-router';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { Screen } from '@/components/Screen';
import { Banner } from '@/components/StateViews';
import { colors, radius, shadow, spacing, typography } from '@/constants/theme';
import { useAuth } from '@/hooks/useAuth';
import { resetPasswordSchema, type ResetPasswordForm } from '@/utils/validation';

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
          Enter your owner email address. If an account exists, we send a password reset link.
        </Text>

        {sent ? (
          <Banner tone="success" message="Reset link sent. Check your email inbox." />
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
              placeholder="owner@shop.com"
              editable={!isSubmitting}
            />
            {serverError ? <Banner tone="error" message={serverError} /> : null}
            <Button label="Send reset link" onPress={handleSubmit(onSubmit)} loading={isSubmitting} />
          </>
        )}
        <Button
          label="Back to sign in"
          variant="ghost"
          onPress={() => router.replace('/(auth)/login')}
          style={styles.back}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: spacing.xl,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadow.card,
  },
  heading: { ...typography.title, color: colors.text, marginBottom: spacing.sm },
  description: { ...typography.body, color: colors.textMuted, marginBottom: spacing.lg },
  back: { marginTop: spacing.md },
});
