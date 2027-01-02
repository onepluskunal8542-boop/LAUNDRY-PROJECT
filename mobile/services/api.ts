import { config } from '@/constants/config';
import type { ApiErrorBody, MeResponse } from '@/types';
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
  method?: 'GET' | 'POST' | 'PATCH';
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
