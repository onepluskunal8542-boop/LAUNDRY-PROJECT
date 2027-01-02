/**
 * Defensive helpers. Every screen reads server data through these so a missing or
 * unexpected field degrades gracefully instead of throwing a white screen.
 */

export function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

export function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

export function asNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : fallback;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  }
  return fallback;
}

export function asBoolean(value: unknown): boolean {
  return value === true;
}

/** Runs a function and swallows any error, returning the fallback instead. */
export function safeCall<T>(fn: () => T, fallback: T, onError?: (error: unknown) => void): T {
  try {
    return fn();
  } catch (error) {
    onError?.(error);
    return fallback;
  }
}

/** Never-negative money helper used for balances shown in the UI. */
export function clampMoney(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0;
}
