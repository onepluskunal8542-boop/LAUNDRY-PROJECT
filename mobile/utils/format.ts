/** Centralised formatting and validation helpers (no mock financial values). */

export function parseDecimalToPaise(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(trimmed)) return null;
  const [rupees, paise = ''] = trimmed.split('.');
  return Number(rupees) * 100 + Number(paise.padEnd(2, '0'));
}

export function formatINR(value: string | number): string {
  const paise = typeof value === 'number' ? Math.round(value * 100) : parseDecimalToPaise(value);
  if (paise === null) return '₹0';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(paise / 100);
}

export function formatToken(token: number): string {
  return String(token).padStart(5, '0');
}

export function friendlyErrorMessage(message: string, status?: number): string {
  if (status === 0 || /network|fetch failed|aborted/i.test(message)) {
    return 'No internet connection. Please check your connection and try again.';
  }
  if (status === 401) return 'Your session has expired. Please sign in again.';
  if (status === 503) return 'The server is temporarily unavailable. Please try again shortly.';
  return message;
}
