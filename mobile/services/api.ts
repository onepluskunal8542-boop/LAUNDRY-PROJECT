import { config } from '@/constants/config';
import type {
  ApiErrorBody,
  Dashboard,
  DevAccount,
  DevAuditEntry,
  DevBusiness,
  DevMonitoring,
  DevOverview,
  MonthlyAnalytics,
  MonthlyPoint,
  MeResponse,
  Order,
  OrderCreatePayload,
  OrderListResponse,
  Receipt,
  TokenPreview,
  UpiLink,
} from '@/types';
import { bytesToBase64 } from '@/utils/base64';
import { friendlyErrorMessage } from '@/utils/format';
import { supabase } from './supabase';

export class ApiClientError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number,
  ) {
    super(friendlyErrorMessage(message, status));
    this.name = 'ApiClientError';
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  idempotencyKey?: string;
}

const RETRYABLE_CODES = new Set(['TIMEOUT', 'NETWORK_ERROR']);

export async function apiFetch<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const isReadOnly = (options.method ?? 'GET') === 'GET';
  try {
    return await apiFetchOnce<T>(path, options);
  } catch (error) {
    const retryable = error instanceof ApiClientError && RETRYABLE_CODES.has(error.code);
    if (!isReadOnly || !retryable) throw error;
    // Single retry: covers a sleeping host that wakes on the second request.
    return apiFetchOnce<T>(path, options);
  }
}

async function apiFetchOnce<T>(path: string, options: RequestOptions = {}): Promise<T> {
  if (!config.isApiConfigured) {
    throw new ApiClientError('API_NOT_CONFIGURED', 'API endpoint is not configured.', 0);
  }
  if (!supabase) {
    throw new ApiClientError('AUTH_NOT_CONFIGURED', 'Authentication is not configured.', 0);
  }
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) {
    throw new ApiClientError('MISSING_TOKEN', 'Please sign in to continue.', 401);
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), config.requestTimeoutMs);
  try {
    const response = await fetch(`${config.apiBaseUrl}${path}`, {
      method: options.method ?? 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        ...(options.idempotencyKey ? { 'Idempotency-Key': options.idempotencyKey } : {}),
      },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });

    const text = await response.text();
    let parsed: unknown = null;
    if (text) {
      try {
        parsed = JSON.parse(text);
      } catch {
        throw new ApiClientError('INVALID_RESPONSE', 'Unexpected server response. Please try again.', response.status);
      }
    }

    if (!response.ok) {
      const err = (parsed as ApiErrorBody | null)?.error;
      throw new ApiClientError(err?.code ?? 'HTTP_ERROR', err?.message ?? 'Unable to complete the request.', response.status);
    }
    return parsed as T;
  } catch (error) {
    if (error instanceof ApiClientError) throw error;
    if (error instanceof Error && error.name === 'AbortError') {
      throw new ApiClientError(
        'TIMEOUT',
        'The server is taking longer than usual to respond. It may be starting up — please try again.',
        0,
      );
    }
    throw new ApiClientError(
      'NETWORK_ERROR',
      'Unable to reach the server. Check your internet connection and try again.',
      0,
    );
  } finally {
    clearTimeout(timeout);
  }
}

export function getMe(): Promise<MeResponse> {
  return apiFetch<MeResponse>('/me');
}

export function getTokenPreview(): Promise<TokenPreview> {
  return apiFetch<TokenPreview>('/orders/next-token-preview');
}

export function createOrder(payload: OrderCreatePayload, idempotencyKey: string): Promise<Order> {
  return apiFetch<Order>('/orders', { method: 'POST', body: payload, idempotencyKey });
}

export function getOrders(query?: string, status?: 'OPEN' | 'CLOSED'): Promise<OrderListResponse> {
  const params = new URLSearchParams();
  if (query?.trim()) params.set('q', query.trim());
  if (status) params.set('status_filter', status);
  const suffix = params.toString() ? `?${params.toString()}` : '';
  return apiFetch<OrderListResponse>(`/orders${suffix}`);
}

export function getOrder(orderId: string): Promise<Order> {
  return apiFetch<Order>(`/orders/${orderId}`);
}

export type ReceiptTemplate = 'order' | 'delivery';

/**
 * Server-rendered WhatsApp text.
 *  - 'order'    -> Template A, the new-order receipt (default, backwards compatible).
 *  - 'delivery' -> Template B, only allowed once the order is closed.
 */
export function getReceipt(orderId: string, template: ReceiptTemplate = 'order'): Promise<Receipt> {
  const suffix = template === 'order' ? '' : `?template=${template}`;
  return apiFetch<Receipt>(`/orders/${orderId}/receipt${suffix}`);
}

export function markReceiptSent(orderId: string): Promise<void> {
  return apiFetch<void>(`/orders/${orderId}/receipt-sent`, { method: 'POST' });
}

export function recordPayment(
  orderId: string,
  amount: string,
  method: 'CASH' | 'UPI',
  idempotencyKey: string,
  note?: string | null,
  transactionReference?: string | null,
): Promise<Order> {
  const body: Record<string, unknown> = { amount, method };
  if (note) body.note = note;
  if (transactionReference) body.transaction_reference = transactionReference;
  return apiFetch<Order>(`/orders/${orderId}/payments`, { method: 'POST', body, idempotencyKey });
}

export function getUpiLink(orderId: string): Promise<UpiLink> {
  return apiFetch<UpiLink>(`/orders/${orderId}/upi-link`);
}

/**
 * Fetches an authenticated image endpoint and returns a data URI. Doing it this way
 * (instead of an <Image headers> trick) keeps working on Android, iOS and web, and
 * never caches a stale amount.
 */
async function authedImageDataUri(path: string): Promise<string> {
  if (!config.isApiConfigured) {
    throw new ApiClientError('API_NOT_CONFIGURED', 'API endpoint is not configured.', 0);
  }
  if (!supabase) {
    throw new ApiClientError('AUTH_NOT_CONFIGURED', 'Authentication is not configured.', 0);
  }
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new ApiClientError('MISSING_TOKEN', 'Please sign in to continue.', 401);

  let response: Response;
  try {
    response = await fetch(`${config.apiBaseUrl}${path}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });
  } catch {
    throw new ApiClientError('NETWORK_ERROR', 'Unable to reach the server. Check your internet connection and try again.', 0);
  }
  if (!response.ok) {
    let message = 'Could not create the UPI QR code.';
    let code = 'HTTP_ERROR';
    try {
      const parsed = (await response.json()) as ApiErrorBody;
      if (parsed?.error) {
        message = parsed.error.message;
        code = parsed.error.code;
      }
    } catch {
      /* non-JSON error body */
    }
    throw new ApiClientError(code, message, response.status);
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  return `data:image/png;base64,${bytesToBase64(bytes)}`;
}

/** QR for a specific order: the owner's uploaded image, else one generated for its balance. */
export function getUpiQrDataUri(orderId: string): Promise<string> {
  return authedImageDataUri(`/orders/${orderId}/upi-qr`);
}

/** The shop's uploaded UPI QR image (used for the Settings preview). */
export function getShopUpiQrDataUri(): Promise<string> {
  return authedImageDataUri('/settings/upi-qr-image');
}

export function uploadUpiQrImage(imageBase64: string, mime: string): Promise<MeResponse> {
  return apiFetch<MeResponse>('/settings/upi-qr-image', {
    method: 'POST',
    body: { image_base64: imageBase64, mime },
  });
}

export function deleteUpiQrImage(): Promise<void> {
  return apiFetch<void>('/settings/upi-qr-image', { method: 'DELETE' });
}

export function closeOrder(orderId: string): Promise<Order> {
  return apiFetch<Order>(`/orders/${orderId}/close`, { method: 'POST' });
}

export function getDashboard(): Promise<Dashboard> {
  return apiFetch<Dashboard>('/dashboard');
}

export function updateSettings(payload: {
  shop_name?: string;
  business_contact?: string;
  receipt_header?: string;
  receipt_footer?: string;
  upi_id?: string;
}): Promise<MeResponse> {
  return apiFetch<MeResponse>('/settings', { method: 'PATCH', body: payload });
}

/* ---------------------------------------------------------------------------------------
 * Owner analytics (owner only — employees are refused by the API on purpose)
 * ------------------------------------------------------------------------------------- */
export function getMonthlyAnalytics(months = 6): Promise<MonthlyAnalytics> {
  return apiFetch<MonthlyAnalytics>(`/analytics/monthly?months=${months}`);
}

/* ---------------------------------------------------------------------------------------
 * Developer console. Every one of these 403s for a shop account, enforced server-side.
 * ------------------------------------------------------------------------------------- */
export function getDevOverview(): Promise<DevOverview> {
  return apiFetch<DevOverview>('/dev/overview');
}

export function getDevBusiness(shopId: string): Promise<DevBusiness & {
  members: DevAccount[];
  recent_orders: Array<{
    token_display: string;
    status: string;
    estimated_total: string;
    received_at: string;
    customer_name: string;
  }>;
  monthly_history: MonthlyPoint[];
}> {
  return apiFetch(`/dev/businesses/${shopId}`);
}

export function setDevBusinessStatus(shopId: string, status: 'active' | 'suspended'): Promise<{ status: string }> {
  return apiFetch(`/dev/businesses/${shopId}/status`, { method: 'PATCH', body: { status } });
}

export function getDevAccounts(): Promise<{ items: DevAccount[] }> {
  return apiFetch<{ items: DevAccount[] }>('/dev/accounts');
}

export function createDevAccount(payload: {
  email: string;
  password: string;
  role: 'developer' | 'owner' | 'employee';
  shop_id?: string | null;
  display_name?: string | null;
}): Promise<{ user_id: string; email: string; role: string; provisioning: string }> {
  return apiFetch('/dev/accounts', { method: 'POST', body: payload });
}

export function updateDevAccount(
  userId: string,
  payload: { status?: 'active' | 'suspended'; role?: 'owner' | 'employee'; display_name?: string; permissions?: Record<string, boolean> },
): Promise<{ user_id: string; changes: Record<string, unknown> }> {
  return apiFetch(`/dev/accounts/${userId}`, { method: 'PATCH', body: payload });
}

export function getDevMonitoring(): Promise<DevMonitoring> {
  return apiFetch<DevMonitoring>('/dev/monitoring');
}

export function getDevAudit(limit = 50): Promise<{ items: DevAuditEntry[] }> {
  return apiFetch<{ items: DevAuditEntry[] }>(`/dev/audit?limit=${limit}`);
}
