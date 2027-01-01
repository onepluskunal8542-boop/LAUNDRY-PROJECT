import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link, router } from 'expo-router';
import { loginSchema, type LoginForm } from '@/utils/validation';
import { BrandMark } from '@/components/BrandMark';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { Screen } from '@/components/Screen';
import { config } from '@/constants/config';
import { colors, radius, spacing, typography } from '@/constants/theme';
import { useAuth } from '@/hooks/useAuth';

export default function LoginScreen() {
  const { signIn } = useAuth();
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } });

  const onSubmit = async ({ email, password }: LoginForm) => {
    setServerError(null);
    try {
      await signIn(email, password);
      router.replace('/(app)/home');
    } catch (error) {
      setServerError(error instanceof Error ? error.message : 'Unable to sign in. Please try again.');
    }
  };

  return (
    <Screen centered>
      <BrandMark />
      <View style={styles.card}>
        <Text style={styles.heading}>Owner sign in</Text>
        {!config.isSupabaseConfigured ? (
          <View style={styles.alert}>
            <Text style={styles.alertText}>
              Authentication is not configured yet. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY.
            </Text>
          </View>
        ) : null}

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
        <Field
          label="Password"
          control={control}
          name="password"
          error={errors.password?.message}
          secureTextEntry
          textContentType="password"
          autoComplete="password"
          placeholder="Enter your password"
          editable={!isSubmitting}
        />

        {serverError ? (
          <View style={styles.alert}>
            <Text style={styles.alertText}>{serverError}</Text>
          </View>
        ) : null}

        <Button label="Sign in" onPress={handleSubmit(onSubmit)} loading={isSubmitting} />
        <Pressable
          accessibilityRole="link"
          onPress={() => router.push('/(auth)/reset-password')}
          style={styles.forgot}
        >
          <Text style={styles.link}>Forgot password?</Text>
        </Pressable>
      </View>
      <Text style={styles.footer}>For the shop owner only. Account creation is handled by support.</Text>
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
    marginTop: spacing.xxl,
  },
  heading: { ...typography.title, color: colors.text, marginBottom: spacing.lg },
  alert: {
    backgroundColor: colors.dangerSoft,
    borderRadius: radius.sm,
    padding: spacing.md,
    marginBottom: spacing.lg,
  },
  alertText: { ...typography.caption, color: colors.danger },
  forgot: { alignItems: 'center', marginTop: spacing.lg, minHeight: 44, justifyContent: 'center' },
  link: { ...typography.label, color: colors.accent },
  footer: { ...typography.caption, color: colors.textMuted, textAlign: 'center', marginTop: spacing.xl },
});
