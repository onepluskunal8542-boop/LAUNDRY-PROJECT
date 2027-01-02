# LaundryDesk — Design System (v1.1 "Premium Counter")

The single source of truth for the redesigned mobile app. Every token below lives in
`mobile/constants/theme.ts`; no screen may hard-code a colour, radius or font.

## 1. Brand idea

A premium Indian laundry counter: calm ivory paper, deep forest ink, one champagne-gold
accent. The screen must be readable at arm's length in a shop with bright daylight and
operable one-handed with a thumb while the other hand holds a cloth bundle.

**Never**: blue SaaS dashboards, gradients, neon, glassmorphism, decorative animation,
dense dashboards, text below 12px, extra navigation sections.

## 2. Colour

| Token | Hex | Use |
| --- | --- | --- |
| `primary` | `#173F35` | Primary buttons, token card, active tab, brand |
| `primaryDark` | `#102E27` | Pressed primary, deep surfaces |
| `primarySoft` | `#E4EDE9` | Chips, quiet green fills |
| `background` | `#F7F5EF` | Screen background (ivory) |
| `surface` | `#FFFFFF` | Cards, inputs, tab bar |
| `gold` | `#C6A66B` | Accent only: CTA plus badge, token rule, active-tab dot |
| `goldSoft` | `#F3EBDC` | Token badge on lists |
| `charcoal` / `text` | `#252B29` | Primary text |
| `textMuted` | `#68736D` | Secondary text, labels, placeholders |
| `border` | `#E8E9E4` | 1px card and input hairlines |
| `success` / `successSoft` | `#25835A` / `#E7F3EC` | Settled balance, PAID pill, success banner |
| `warning` / `warningSoft` | `#B66B38` / `#FFF1E9` | Money still due, OPEN pill |
| `danger` / `dangerSoft` | `#C44B4B` / `#FBEDED` | Errors, destructive confirmations |
| `overlay` | `rgba(16,46,39,0.45)` | Modal scrim |

Gold discipline: at most one gold element per screen region. It is never used for body
text or for financial figures.

## 3. Type scale (Inter)

Loaded once in `app/_layout.tsx` via `@expo-google-fonts/inter`
(`Inter_400Regular`, `500Medium`, `600SemiBold`, `700Bold`).

| Token | Size / line / tracking | Use |
| --- | --- | --- |
| `display` | 26 / 32 / -0.4 | Shop name, screen headline |
| `title` | 20 / 26 / -0.2 | Screen and dialog titles |
| `subtitle` | 16 / 22 | Card headings |
| `body` | 15 / 22 | Body copy, list rows |
| `bodyStrong` | 15 / 22 semibold | Names, emphasis |
| `label` | 13 / 18 semibold | Field labels, uppercase section headers |
| `caption` | 12.5 / 17 | Hints, metadata (the floor — nothing smaller) |
| `amount` | 22 / 28 bold | In-card money |
| `amountLarge` | 30 / 36 bold | Balance headline on the order screen |
| `token` | 40 / 48 bold, tracking 4 | Token on the create screen |
| `tokenLarge` | 56 / 64 bold, tracking 8 | Token on the order screen |

Amounts always render through `formatINR()` — Indian lakh grouping, `₹1,25,000`.

## 4. Space, radius, elevation

- Spacing scale: 4, 8, 12, 16, 24, 32, 48 (`spacing.xs … xxxl`).
- Screen padding 16; card padding 16; content max width 560 (tablet/web).
- Radius: 10 / 14 / 18 / 24 / pill.
- Elevation is intentionally almost invisible: `shadow.card` (iOS 6% opacity, Android
  `elevation: 2`). No heavy drop shadows.

## 5. Touch and accessibility

- Primary controls are ≥ **52px** tall (`touch.minHeight`); secondary chips ≥ 44px.
- Every icon-only control is ≥ 44×44 with an `accessibilityLabel`.
- Selected states use `accessibilityState={{ selected }}`; buttons announce `busy`.
- Contrast: forest on ivory ≈ 11:1, muted text on white ≈ 4.8:1, white on forest ≈ 11:1.

## 6. Components

| Component | Notes |
| --- | --- |
| `Screen` | Safe-area ivory canvas, keyboard-avoiding, scroll or fixed body |
| `PageHeader` | 44px round back button + title/subtitle |
| `Button` | `primary` / `secondary` / `ghost` / `danger`, `size="large"` 58px, loading spinner |
| `Field` | 56px input, label, inline error, hint; plain **or** react-hook-form bound (`onChangeText → field.onChange`) |
| `Card` / `CardSection` | White surface, hairline border, soft shadow |
| `StatCard` | Home dashboard tile; value colour carries meaning (green/amber) |
| `SegmentedControl` | All / Open / Closed filter, radio semantics |
| `TokenBadge` | `small` (gold pill in lists) and `large` (forest hero with gold rule) |
| `OrderRow` | Token · name · amount · date · OPEN/PAID/CLOSED pill |
| `ConfirmDialog` | Blocks on `Modal`, used before closing an order and signing out |
| `UpiQrCard` | Upload the bank/app QR image, preview it, remove it; states "using your image" vs using your UPI ID |
| `Banner` | info / success / warning / error, dismissible |
| `EmptyView` / `ErrorView` / `LoadingView` | Explicit states — a screen is never silent |
| `BrandMark` | Monogram + wordmark drawn with primitives (no image dependency) |

## 7. Screen specifications

**Login** — ivory background, white card, monogram + tagline, email/password (56px),
primary "Sign in" (58px), "Forgot password?" link, gold rule, footnote.

**Home** — shop name (2 lines max) + time-of-day greeting, gold-plus forest "New order"
CTA showing the next token, search entry, four today tiles (orders, collected, pending,
open), recent orders with "See all". Nothing else — no charts, no extra modules.

**Orders** — title, debounced search (token / name / mobile), All/Open/Closed segmented
control, count line, result rows, pull-to-refresh, explicit empty and error states.

**New order** — next-token card, customer name + Indian mobile (numeric keypad), clothes
chips with quantity steppers (handwritten tag still goes on the clothes), total, advance,
cash/UPI, auto-calculated balance, delivery date presets + exact date, single 58px
"Create order". Duplicate submits are blocked by an idempotency key.

**Order details** — huge 5-digit token on forest, customer + phone, status pill
(OPEN / PAID · READY TO CLOSE / CLOSED), balance headline with total and paid beside it,
clothes list, **Collect by UPI** card (server-rendered forest QR for the exact balance,
"Open UPI app"), **Record payment** (amount + Full/₹100/₹200/₹500 quick-fill, CASH/UPI,
200-char note), payment history with notes, WhatsApp receipt, and "Close order" enabled
only at zero balance behind a confirmation dialog.

**Settings** — shop name, UPI ID, **Your own UPI QR** (upload / preview / replace / remove,
with the photo picker loaded lazily so older installs never crash), receipt header/footer,
save, signed-in account, sign out (with confirmation), version footnote.

## 8. Interaction rules

1. Never silently fail: every mutation surfaces a `Banner` (success or the real error).
2. Consequential actions (close order, sign out) require confirmation; close stays
   disabled while a balance is due.
3. Financial history is append-only — the UI states this next to the payment list.
4. WhatsApp is always "open and review": the copy never claims a message was delivered.
5. Loading, empty and error states exist for every query.
6. Offline writes are refused with a clear message; nothing is queued locally.
