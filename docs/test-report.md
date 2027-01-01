# LaundryDesk — Test Report

## Phase 0 results (2027-01-01)

### Database migrations (real PostgreSQL via PGlite WASM)
Command: `npm run validate:sql`
- `0001_init.sql` — PASS
- `0002_rls_and_functions.sql` — PASS
- `seed.sql` — PASS (initial shop, configurable receipt header, counter = 0; no sample orders)
- Constraint check `UNIQUE(shop_id, token_number)` — PASS
- RLS enabled on 8 tables — PASS
- Cross-shop RLS isolation (user A sees only shop A) — PASS
- Cross-shop `allocate_order_token` guard raises `FORBIDDEN` — PASS
- Sequential allocation returned tokens `1`, `2` — PASS

Two defects were found and fixed during this validation: an expression in a `UNIQUE` constraint (replaced with a unique functional index) and a missing `::uuid` cast / `USAGE` grant in the RLS helper schema. Final run passes cleanly.

### Backend (pytest)
Command: `cd backend && python3 -m pytest -q` → **15 passed**
- Health OK / DB unavailable 503 / OpenAPI available (3)
- Auth enforcement: missing token 401, invalid token 401, shop profile + RLS context applied, unlinked account 403, verifier error envelope, write rate limit 429 (6)
- Real PyJWT verification: valid HS256 token, expired token, wrong audience, wrong issuer, tampered signature, HTTPS config validation (6)

Phase 0 uses test doubles for HTTP contract tests; real Postgres transaction/concurrency tests (concurrent token allocation, payment idempotency) are scheduled for Phases 1–5 against the owner's Supabase test database.

### Mobile
- `npm run typecheck` (`tsc --noEmit`, TypeScript 6.0) — **PASS**
- `npm test` (node:test via tsx) — **7 passed** (INR/paise parsing & formatting, 5-digit token formatting, friendly errors, login/reset validation)
- `npx expo install --check` — **Dependencies are up to date**
- `npx expo export --platform android` — **PASS** (1512 modules, Hermes bytecode bundle produced)

### Not yet performed
- Live Supabase provisioning, live `/health` against cloud Postgres, deployed backend
- EAS signed release APK build (requires Expo/EAS credentials)
- Physical Android device installation, keyboard, WhatsApp handoff, offline/reconnect, restart persistence — **pending owner execution** (per owner decision)
