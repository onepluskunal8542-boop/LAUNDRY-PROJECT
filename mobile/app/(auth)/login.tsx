import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BrandMark } from '@/components/BrandMark';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { Banner } from '@/components/StateViews';
import { config } from '@/constants/config';
import { colors, layout, radius, shadow, spacing, typography } from '@/constants/theme';
import { useAuth } from '@/hooks/useAuth';
import { loginSchema, type LoginForm } from '@/utils/validation';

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
      router.replace('/(app)/(tabs)/home');
    } catch (error) {
      setServerError(error instanceof Error ? error.message : 'Unable to sign in. Please try again.');
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right', 'bottom']}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.card}>
            <BrandMark />
            <Text style={styles.heading}>Sign in</Text>
            <Text style={styles.subheading}>Sign in to manage today’s orders.</Text>

            {!config.isSupabaseConfigured ? (
              <Banner tone="warning" message="Authentication is not configured. Set the Supabase environment variables." />
            ) : null}

            <Field
              label="Email"
              control={control}
              name="email"
              error={errors.email?.message}
              keyboardType="email-address"
              textContentType="emailAddress"
              autoComplete="email"
              placeholder="you@shop.com"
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
              returnKeyType="go"
              onSubmitEditing={() => void handleSubmit(onSubmit)()}
            />

            {serverError ? <Banner tone="error" message={serverError} /> : null}

            <Button label="Sign in" onPress={handleSubmit(onSubmit)} loading={isSubmitting} size="large" />

            <Pressable
              accessibilityRole="link"
              onPress={() => router.push('/(auth)/reset-password')}
              style={styles.forgot}
            >
              <Text style={styles.forgotText}>Forgot password?</Text>
            </Pressable>
          </View>

          <View style={styles.goldRule} />
          <Text style={styles.footnote}>Owner, staff and developer accounts · Orders sync to the cloud</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: layout.screenPadding,
    paddingBottom: spacing.xxxl,
  },
  card: {
    width: '100%',
    maxWidth: layout.maxContentWidth,
    alignSelf: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xl,
    ...shadow.card,
  },
  heading: { ...typography.title, color: colors.text, textAlign: 'center', marginTop: spacing.xl },
  subheading: { ...typography.body, color: colors.textMuted, textAlign: 'center', marginBottom: spacing.xl },
  forgot: { alignSelf: 'center', paddingVertical: spacing.md, paddingHorizontal: spacing.lg, minHeight: 44, justifyContent: 'center' },
  forgotText: { ...typography.bodyStrong, color: colors.primary, textDecorationLine: 'underline' },
  goldRule: { width: 40, height: 2, backgroundColor: colors.gold, borderRadius: 2, alignSelf: 'center', marginTop: spacing.xl },
  footnote: { ...typography.caption, color: colors.textMuted, textAlign: 'center', marginTop: spacing.md },
});
