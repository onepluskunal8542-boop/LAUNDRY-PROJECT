/** Centralised formatting and validation helpers (no mock financial values). */

export function parseDecimalToPaise(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(trimmed)) return null;
  const [rupees, paise = ''] = trimmed.split('.');
  return Number(rupees) * 100 + Number(paise.padEnd(2, '0'));
}

/**
 * Indian digit grouping: last three digits, then groups of two (₹1,25,000).
 * Implemented by hand rather than Intl so the output is identical on Android
 * Hermes, iOS and web regardless of the device locale.
 */
export function groupIndianDigits(digits: string): string {
  const clean = digits.replace(/^0+(?=\d)/, '');
  if (clean.length <= 3) return clean;
  const last3 = clean.slice(-3);
  const rest = clean.slice(0, -3);
  const restGrouped = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${restGrouped},${last3}`;
}

/** ₹1,25,000 style currency. Whole rupees drop the decimals; paise keep two. */
export function formatINR(value: string | number, options: { decimals?: 'auto' | 'always' | 'never' } = {}): string {
  const paise = typeof value === 'number' ? Math.round(value * 100) : parseDecimalToPaise(value);
  if (paise === null) return '₹0';
  const negative = paise < 0;
  const abs = Math.abs(paise);
  const rupees = Math.floor(abs / 100);
  const fraction = abs % 100;
  const mode = options.decimals ?? 'auto';
  const showPaise = mode === 'always' || (mode === 'auto' && fraction !== 0);
  const body = `${groupIndianDigits(String(rupees))}${showPaise ? `.${String(fraction).padStart(2, '0')}` : ''}`;
  return `${negative ? '-' : ''}₹${body}`;
}

/** Currency split for large display figures (symbol stays small, digits big). */
export function formatINRForDisplay(value: string | number): { symbol: string; amount: string } {
  const formatted = formatINR(value);
  return formatted.startsWith('-')
    ? { symbol: '-₹', amount: formatted.slice(2) }
    : { symbol: '₹', amount: formatted.slice(1) };
}

export function formatToken(token: number): string {
  return String(token).padStart(5, '0');
}

/** DD MMM, e.g. 01 Jan */
export function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
}

export function formatDayLabel(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short' });
}

export function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
}

export function friendlyErrorMessage(message: string, status?: number): string {
  if (/server is taking longer|starting up/i.test(message)) {
    return 'The server is taking longer than usual to respond. It may be starting up — please try again.';
  }
  if (status === 0 || /network|fetch failed|unable to reach/i.test(message)) {
    return 'Unable to reach the server. Check your internet connection and try again.';
  }
  if (status === 401) return 'Your session has expired. Please sign in again.';
  if (status === 503) return 'The server is temporarily unavailable. Please try again shortly.';
  return message;
}
