import { Platform } from 'react-native';

/**
 * LaundryDesk design tokens — premium Indian business app.
 *
 * Forest green = trust and primary actions. Ivory = warm, calm background.
 * White = cards. Champagne gold = sparing accent (premium cue, never for body text).
 * All contrast pairs below meet WCAG AA for their text size.
 */
export const colors = {
  primary: '#173F35',
  primaryDark: '#102E27',
  primarySoft: '#E4EDE9',
  background: '#F7F5EF',
  surface: '#FFFFFF',
  gold: '#C6A66B',
  goldSoft: '#F3EBDC',
  charcoal: '#252B29',
  text: '#252B29',
  textMuted: '#68736D',
  border: '#E8E9E4',
  success: '#25835A',
  successSoft: '#E7F3EC',
  warning: '#B66B38',
  warningSoft: '#FFF1E9',
  danger: '#C44B4B',
  dangerSoft: '#FBEDED',
  white: '#FFFFFF',
  overlay: 'rgba(16, 46, 39, 0.45)',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
} as const;

export const radius = {
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
  pill: 999,
} as const;

/** Inter is loaded in app/_layout.tsx; these names must match the loaded faces. */
export const fonts = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
  mono: Platform.select({ android: 'monospace', default: 'Menlo' }) as string,
} as const;

export const typography = {
  fontFamily: fonts.regular,
  /** Big greeting / screen headline */
  display: { fontFamily: fonts.bold, fontSize: 26, lineHeight: 32, letterSpacing: -0.4 },
  /** Screen titles */
  title: { fontFamily: fonts.bold, fontSize: 20, lineHeight: 26, letterSpacing: -0.2 },
  /** Card headings */
  subtitle: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 22 },
  /** Body copy */
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22 },
  /** Emphasised body */
  bodyStrong: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 22 },
  /** Field labels, small headings, uppercase captions */
  label: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18 },
  caption: { fontFamily: fonts.regular, fontSize: 12.5, lineHeight: 17 },
  /** Financial figures */
  amount: { fontFamily: fonts.bold, fontSize: 22, lineHeight: 28, letterSpacing: -0.4 },
  amountLarge: { fontFamily: fonts.bold, fontSize: 30, lineHeight: 36, letterSpacing: -0.8 },
  /** Token digits */
  token: { fontFamily: fonts.bold, fontSize: 40, lineHeight: 48, letterSpacing: 4 },
  tokenLarge: { fontFamily: fonts.bold, fontSize: 56, lineHeight: 64, letterSpacing: 6 },
} as const;

export const touch = { minHeight: 52, minTouchTarget: 44 } as const;

/** Soft, business-appropriate elevation. Deliberately subtle. */
export const shadow = {
  card: Platform.select({
    ios: { shadowColor: '#102E27', shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
    android: { elevation: 2 },
    default: {},
  }),
  raised: Platform.select({
    ios: { shadowColor: '#102E27', shadowOpacity: 0.12, shadowRadius: 18, shadowOffset: { width: 0, height: 8 } },
    android: { elevation: 5 },
    default: {},
  }),
} as const;

export const layout = {
  screenPadding: spacing.lg,
  cardPadding: spacing.lg,
  maxContentWidth: 560,
} as const;
