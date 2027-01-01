import { Redirect } from 'expo-router';
import { useAuth } from '@/hooks/useAuth';

export default function Index() {
  const { status } = useAuth();
  if (status === 'authenticated') return <Redirect href="/(app)/home" />;
  return <Redirect href="/(auth)/login" />;
}
