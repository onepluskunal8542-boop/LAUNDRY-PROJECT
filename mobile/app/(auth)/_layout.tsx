import { Stack } from 'expo-router';
import { RouteErrorBoundary } from '@/components/AppErrorBoundary';

export default function AuthLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}

export const ErrorBoundary = RouteErrorBoundary;
