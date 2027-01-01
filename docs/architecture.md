# LaundryDesk — Architecture

## System overview

```
Android APK (Expo / React Native / TypeScript)
  |  HTTPS, Authorization: Bearer <Supabase access JWT>
  v
FastAPI backend (Pydantic v2, SQLAlchemy 2.x, psycopg 3)
  |  JWT verification via Supabase JWKS (RS256/ES256; HS256 legacy fallback)
  |  Per-transaction RLS context: set_config('request.jwt.claims', ..., true) + SET LOCAL ROLE authenticated
  v
Supabase PostgreSQL (migrations, RLS, atomic token allocator, NUMERIC ledger)
  +-- Supabase Auth (owner email/password, password reset; no public signup)
  +-- Supabase Storage (future: shop UPI QR images, RLS protected)
  +-- WhatsApp click-to-chat (wa.me handoff; manual send by owner)
```

## Core principles
1. **Token is the primary key of the business workflow.** Five-digit zero-padded, sequential, unique per shop, never reused. Allocated only inside the successful order-creation transaction.
2. **Server is the sole authority** for tokens, balances, and shop identity. Clients never allocate tokens or compute authoritative balances.
3. **Shop isolation at two layers:** every query derives `shop_id` from the verified JWT → `shop_members`, and PostgreSQL RLS enforces the same boundary using `auth.current_shop_id()`.
4. **Immutable financial history:** payments are append-only (no DELETE privilege granted at runtime). Balances are derived from `order_financials` (SUM of payments).
5. **No fake success:** no offline queuing of financial writes; idempotency keys protect retries; UPI is manually confirmed; WhatsApp send is never inferred.

## Auth & authorization flow
- Owner account is created out-of-band in Supabase Auth (Dashboard/Admin API); no public registration endpoint.
- `shop_members` maps `auth.users.id` → `shop_id` with a single `owner` role in v1.
- Mobile stores the Supabase session in Expo SecureStore via `@supabase/supabase-js`, which handles token rotation.
- FastAPI verifies the JWT signature against Supabase JWKS, checks `iss`, `aud=authenticated`, `exp`, `sub`, sets the transaction-scoped claims/role, then resolves `shop_id`.
- Supabase **anon/publishable** key is in the APK by design (not a secret). **Service-role key is server/admin-only.**

## Database
Authoritative schema: `database/schema.sql` (generated from `database/migrations/`).

| Table | Purpose |
|---|---|
| `shops` | Shop identity, currency, timezone |
| `shop_settings` | Configurable receipt header/footer, UPI ID/QR path, token max |
| `shop_token_counters` | Row-level lock target (`last_token`), one row per shop |
| `shop_members` | Supabase Auth user → shop ownership |
| `customers` | Reusable per shop on `UNIQUE(shop_id, phone_e164)` |
| `orders` | Token, status (`OPEN`/`CLOSED`), estimated total, timestamps |
| `order_items` | Clothing line items with positive integer quantity |
| `payments` | Independent cash/UPI payment rows with `idempotency_key` |

Constraints: UUID PKs, `NUMERIC(12,2)` money, check constraints on status/amount/quantity/closure consistency, `ON DELETE RESTRICT`, `UNIQUE(shop_id, token_number)`, indexes on shop/date/status/customer.

`allocate_order_token(shop_id)` is `SECURITY DEFINER`, verifies `p_shop_id = auth.current_shop_id()`, locks the counter row `FOR UPDATE`, checks `token_max`, increments, and returns the token. Any failure in the surrounding transaction rolls back the increment.

## Backend modules
`core/` (config, structured JSON logging, JWKS security, DB/RLS context, error envelope, rate limiting), `dependencies/` (auth → `AuthContext`, DB session), `schemas/` (typed Pydantic models), `services/` (business logic), `routers/` (HTTP endpoints), `models/` (ORM), `tests/`.

## Mobile modules
`app/` (Expo Router screens), `components/` (theme-consistent reusable UI), `hooks/` (`useAuth`), `services/` (`api`, `supabase`), `types/`, `constants/` (theme, config), `assets/` (generated brand assets), `utils/` (formatting, centralised Zod validation), `__tests__/`.

Design tokens: navy `#142B4F`, white/light neutral surfaces, success green `#1F8A5B`, 8px spacing scale, 12–16px radii, touch targets >= 52px, high-contrast primary buttons.

## Security controls
- Verified JWT + shop ownership on every business endpoint; RLS defense in depth.
- HTTPS only; CORS allowlist; security-neutral structured logging (no tokens, phone numbers, or secrets).
- Rate limiting on write endpoints (per-instance sliding window; shared limiter needed for multi-instance hosting).
- No DELETE grants on business tables at runtime; no destructive account deletion in v1.
- Owner data export endpoint planned in Phase 5/6 for data ownership.
