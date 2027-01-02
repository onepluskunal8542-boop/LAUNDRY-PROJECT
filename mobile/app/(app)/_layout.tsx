import React from 'react';
import { Redirect, Stack } from 'expo-router';
import { colors } from '@/constants/theme';
import { useAuth } from '@/hooks/useAuth';
import { RouteErrorBoundary } from '@/components/AppErrorBoundary';

export default function AppLayout() {
  const { status } = useAuth();
  if (status !== 'authenticated') return <Redirect href="/(auth)/login" />;
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
        animation: 'slide_from_right',
      }}
    >
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="new-order" options={{ presentation: 'card' }} />
      <Stack.Screen name="order/[id]" options={{ presentation: 'card' }} />
      <Stack.Screen name="pay/[id]" options={{ presentation: 'card' }} />
      <Stack.Screen name="dev/accounts" options={{ presentation: 'card' }} />
      <Stack.Screen name="dev/monitoring" options={{ presentation: 'card' }} />
      <Stack.Screen name="dev/shop/[id]" options={{ presentation: 'card' }} />
    </Stack>
  );
}

export const ErrorBoundary = RouteErrorBoundary;
