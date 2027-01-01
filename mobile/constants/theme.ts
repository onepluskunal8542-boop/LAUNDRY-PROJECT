import { Platform } from 'react-native';

export const colors = {
  primary: '#142B4F',
  primaryDark: '#0E1F3A',
  primarySoft: '#E8EEF7',
  accent: '#2E5A9E',
  success: '#1F8A5B',
  successSoft: '#E7F5EE',
  danger: '#C0392B',
  dangerSoft: '#FDECEA',
  background: '#F6F8FB',
  surface: '#FFFFFF',
  surfaceMuted: '#EEF2F7',
  border: '#DCE3ED',
  text: '#16233B',
  textMuted: '#5A6B82',
  white: '#FFFFFF',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  pill: 999,
} as const;

export const typography = {
  fontFamily: Platform.select({ android: 'Roboto', default: 'System' }),
  monoFamily: Platform.select({ android: 'monospace', default: 'Menlo' }),
  display: { fontSize: 28, fontWeight: '700' as const, lineHeight: 36 },
  title: { fontSize: 20, fontWeight: '700' as const, lineHeight: 28 },
  subtitle: { fontSize: 16, fontWeight: '600' as const, lineHeight: 22 },
  body: { fontSize: 15, fontWeight: '400' as const, lineHeight: 22 },
  label: { fontSize: 13, fontWeight: '600' as const, lineHeight: 18 },
  caption: { fontSize: 12, fontWeight: '400' as const, lineHeight: 17 },
  token: { fontSize: 34, fontWeight: '700' as const, lineHeight: 42, letterSpacing: 3 },
};

export const touch = { minHeight: 52 } as const;
