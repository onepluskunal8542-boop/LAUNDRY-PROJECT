# LaundryDesk — Release Notes

## 0.1.0 — Phase 0 Foundation (2027-01-01)
- Initialised clean repository structure (`mobile/`, `backend/`, `database/`, `docs/`).
- PostgreSQL schema with 8 tables, RLS policies, indexes, check constraints, view for DB-calculated balances, and atomic `allocate_order_token` function.
- FastAPI core: structured JSON logging, JWKS JWT verification, transaction-scoped RLS context, consistent error envelope, CORS allowlist, rate limiting, `/health` and `/me`.
- Expo SDK 58 / React Native app shell: branded icon, splash, design tokens, owner login, password reset, SecureStore session persistence, protected home screen, API client.
- Documentation and automated tests; local Android JS bundle verified.

**Not included (later phases):** order creation, token preview endpoint, search/history, WhatsApp receipts, payments, closure, dashboard statistics, UPI QR upload, owner data export, deployed backend, signed APK, device testing.
