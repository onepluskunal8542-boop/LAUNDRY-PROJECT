# LaundryDesk — Release Notes

## 0.1.0 — Phase 0 Foundation (2027-01-01)
- Initialised clean repository structure (`mobile/`, `backend/`, `database/`, `docs/`).
- PostgreSQL schema with 8 tables, RLS policies, indexes, check constraints, view for DB-calculated balances, and atomic `allocate_order_token` function.
- FastAPI core: structured JSON logging, JWKS JWT verification, transaction-scoped RLS context, consistent error envelope, CORS allowlist, rate limiting, `/health` and `/me`.
- Expo SDK 58 / React Native app shell: branded icon, splash, design tokens, owner login, password reset, SecureStore session persistence, protected home screen, API client.
- Documentation and automated tests; local Android JS bundle verified.

**Not included (later phases):** order creation, token preview endpoint, search/history, WhatsApp receipts, payments, closure, dashboard statistics, UPI QR upload, owner data export, deployed backend, signed APK, device testing.

## 1.0.0 — Complete order workflow (2027-01-02)

**New**
- New Order screen: customer details, quick-add clothing items with quantity steppers, total, optional advance (cash/UPI), delivery date, live token preview.
- Atomic 5-digit sequential token allocation per shop; token is reserved only on successful creation.
- Order Created / Order Details screen: large token, items, totals, payment history, status.
- Search by token number, customer name or mobile; OPEN/CLOSED filters; recent orders.
- WhatsApp receipt via click-to-chat with server-built, URL-encoded message; manual "receipt sent" tracking.
- Payments: multiple cash/UPI entries, server-calculated balance, overpayment rejected, idempotent retries.
- Order closure: only at zero balance, duplicate-close safe, full history retained.
- Dashboard: open orders, outstanding balance, collected today, orders today.
- Settings screen: shop name, receipt header/footer, UPI ID (configurable, never hardcoded).
- Over-the-air updates (EAS Update) plus automatic update check with a "Restart now" prompt.

**Fixed**
- Phone numbers must be a valid 10-digit Indian number or an explicit `+CC` number (a 9-digit number could previously become a wrong WhatsApp target).
- Search filters failed with a Postgres "ambiguous parameter" error.
- APK builds could ship without backend configuration — the build now fails instead.
- Cold-start requests aborted after 15 s and were mislabelled "no internet".

**Known limitations**
- Physical device testing still pending owner verification.
- Render free plan sleeps when idle; upgrade recommended for daily use.
- Rate limiting is per-instance in memory.

### 1.0.0 hotfix (OTA `f62edbef-b6ae-4c50-8d7c-acef6ee23d5c`)
- **Critical:** email/password/name fields could not be typed into on a real Android device. React Native reports typing through `onChangeText`, while react-hook-form's generic `onChange` expects a DOM-style event, so controlled inputs stayed empty. The field component now binds `onChangeText` explicitly; a source-contract regression test was added.
- Delivered over-the-air on the `preview` channel (runtimeVersion 1.0.0) — no reinstall required.
- Root cause of why it passed earlier verification: the web build uses DOM events, so the browser walkthrough exercised a different code path than the phone.
