import { useQuery } from '@tanstack/react-query';
import { getMe } from '@/services/api';
import type { MeResponse } from '@/types';

export interface Session {
  me: MeResponse | undefined;
  isLoading: boolean;
  isError: boolean;
  /** Human-readable failure, if the session could not be loaded. */
  meQueryError: string | null;
  refetch: () => void;
  role: MeResponse['role'];
  isDeveloper: boolean;
  isOwner: boolean;
  isEmployee: boolean;
  displayName: string | null;
  shopName: string | null;
  /** Server-decided permission, mirrored in the UI only to hide what would be refused. */
  can: (permission: string) => boolean;
}

/**
 * The single source of truth for "who am I" in the app.
 *
 * The role and permissions come from `GET /me`, which resolves them from the database on
 * every request — nothing about the role is stored on the device or trusted from the client.
 */
export function useSession(): Session {
  const me = useQuery({ queryKey: ['me'], queryFn: getMe, staleTime: 60_000 });
  const role = me.data?.role ?? 'owner';

  return {
    me: me.data,
    isLoading: me.isLoading,
    isError: me.isError,
    meQueryError: me.error instanceof Error ? me.error.message : null,
    refetch: () => void me.refetch(),
    role,
    isDeveloper: role === 'developer',
    isOwner: role === 'owner',
    isEmployee: role === 'employee',
    displayName: me.data?.display_name ?? null,
    shopName: me.data?.shop?.name ?? null,
    can: (permission: string) => Boolean(me.data?.permissions?.[permission]),
  };
}

export const PERM = {
  verifyUpi: 'payment.verify_upi',
  closeOrder: 'order.close',
  analytics: 'analytics.view',
  settings: 'settings.manage',
  staff: 'staff.view',
} as const;
