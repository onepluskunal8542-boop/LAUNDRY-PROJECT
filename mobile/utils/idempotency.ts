import * as Crypto from 'expo-crypto';

/**
 * Idempotency key for a financial write. Generated once per user action and reused
 * across retries so a duplicated request can never create a second order or payment.
 */
export function newIdempotencyKey(prefix = 'ld'): string {
  const random =
    typeof Crypto.randomUUID === 'function'
      ? Crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  return `${prefix}-${random}`;
}
