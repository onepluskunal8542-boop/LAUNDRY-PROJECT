/**
 * Small in-memory error journal (no native modules, cannot itself fail).
 *
 * A crash on a phone that never leaves the shop is nearly impossible to debug, so the
 * app keeps the last errors it saw and shows them in Settings → Diagnostics, where the
 * owner can share them on WhatsApp in one tap.
 */
export interface ErrorEntry {
  at: string;
  scope: string;
  message: string;
}

const MAX_ENTRIES = 25;
const entries: ErrorEntry[] = [];
const listeners = new Set<() => void>();

function describe(error: unknown): string {
  if (error instanceof Error) {
    return `${error.name}: ${error.message}`.slice(0, 300);
  }
  if (typeof error === 'string') return error.slice(0, 300);
  try {
    return JSON.stringify(error).slice(0, 300);
  } catch {
    return 'Unknown error';
  }
}

export function recordError(scope: string, error: unknown): void {
  try {
    entries.unshift({ at: new Date().toISOString(), scope, message: describe(error) });
    if (entries.length > MAX_ENTRIES) entries.length = MAX_ENTRIES;
    listeners.forEach((listener) => {
      try {
        listener();
      } catch {
        /* a listener must never break error logging */
      }
    });
  } catch {
    /* logging must never throw */
  }
}

export function readErrors(): ErrorEntry[] {
  return [...entries];
}

export function clearErrors(): void {
  entries.length = 0;
  listeners.forEach((listener) => {
    try {
      listener();
    } catch {
      /* ignore */
    }
  });
}

export function subscribeErrors(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function formatErrorsForSharing(header: string): string {
  if (entries.length === 0) return `${header}\n\nNo errors recorded in this session.`;
  const lines = entries.map((entry) => `${entry.at} · ${entry.scope} · ${entry.message}`);
  return `${header}\n\n${lines.join('\n')}`;
}
