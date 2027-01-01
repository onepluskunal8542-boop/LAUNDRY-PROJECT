# Phase 0 Report — Architecture & Foundation

**Date:** 2027-01-01
**Status:** Implementation complete and locally verified; cloud provisioning and signed APK pending owner credentials.
**Scope rule observed:** No Phase 1–4 features implemented.

## Implementation summary
- Greenfield repository created at `LaundryDesk/` with clean separation of mobile, backend, database, docs.
- Foundation PostgreSQL schema with shop isolation, owner membership mapping, configurable shop settings, atomic token allocator (unused until Phase 1), and RLS enforced under a least-privilege `authenticated` role.
- FastAPI core with JWKS-backed JWT verification, per-transaction RLS context, structured JSON logs, error envelope, rate limiting, `/health` (DB-backed) and `/me`.
- Expo SDK 58 Android app shell with branded icon/splash, design tokens, owner login, password reset, SecureStore session persistence/restoration, protected home screen reading live `/me` via TanStack Query, and centralised API client.
- No mock production data, no fake buttons, no hardcoded credentials, no public registration.

## Files created
**Root:** `.gitignore`, `README.md`, `package.json`
**Database:** `migrations/0001_init.sql`, `migrations/0002_rls_and_functions.sql`, `schema.sql`, `seed.sql`, `validate_migrations.mjs`
**Backend:** `requirements.txt`, `.env.example`, `pytest.ini`, `app/__init__.py`, `app/main.py`, `app/core/{config,logging,errors,db,security,rate_limit}.py`, `app/dependencies/auth.py`, `app/models/__init__.py`, `app/schemas/{common,shop}.py`, `app/services/shop.py`, `app/routers/{health,me}.py`, `tests/{conftest,test_health,test_auth,test_token_verifier}.py`
**Mobile:** `package.json`, `app.json`, `eas.json`, `babel.config.js`, `tsconfig.json`, `app/_layout.tsx`, `app/index.tsx`, `app/(auth)/{_layout,login,reset-password}.tsx`, `app/(app)/{_layout,home}.tsx`, `components/{Screen,Button,Field,BrandMark,StateViews}.tsx`, `hooks/useAuth.tsx`, `services/{supabase,api}.ts`, `types/index.ts`, `constants/{theme,config}.ts`, `utils/{format,validation}.ts`, `assets/{icon,adaptive-icon,splash,favicon}.png`, `assets/logo.svg`, `assets/generate_brand.py`, `__tests__/{format,validation}.test.ts`
**Docs:** `architecture.md`, `api.md`, `setup.md`, `deployment.md`, `backup-recovery.md`, `user-guide.md`, `test-report.md`, `release-notes.md`, `phase0-report.md`, plus `analysis-and-phase0-plan.md`.

## Files modified
None (greenfield workspace; existing environment untouched). Connected Vercel project `writewise` untouched.

## Database migrations
1. `0001_init.sql` — shops, shop_settings, shop_token_counters, shop_members, customers, orders, order_items, payments, `order_financials` view, `updated_at` triggers, indexes and constraints.
2. `0002_rls_and_functions.sql` — `auth.current_user_id()`, `auth.current_shop_id()`, `allocate_order_token(uuid)`, RLS policies and least-privilege grants on all 8 tables.
3. `seed.sql` — initial shop (`shivaay-laundry`) and configurable defaults; no sample business records.

## Actual test results
- SQL migrations + RLS isolation + token allocator: **PASS** (`npm run validate:sql`, real PostgreSQL WASM).
- Backend pytest: **15 passed** (`cd backend && python3 -m pytest -q`).
- Mobile TypeScript typecheck: **PASS** (`npm run typecheck`, TS 6.0).
- Mobile unit tests: **7 passed** (`npm test`).
- Expo dependency check: **up to date** (`npx expo install --check`).
- Android JS bundle export: **PASS** (`npx expo export --platform android`, 1512 modules, Hermes bytecode).
- Live uvicorn smoke check: server starts, `/docs` 200, `/health` returns 503 `DATABASE_NOT_CONFIGURED` because no cloud DB credentials exist yet (expected).

See `docs/test-report.md` for details.

## Build status
- **Signed release APK:** NOT built — requires Expo/EAS credentials (owner selected EAS build path).
- **Android JS bundle:** compiled successfully; no native APK compiled locally (no Android SDK in environment).

## Known limitations
1. No live Supabase project, production DB, or Supabase Auth yet — owner must provide access.
2. No deployed HTTPS backend yet — owner must select persistent host and provide access.
3. No signed APK yet — EAS credentials pending.
4. No physical Android device testing — owner selected "record as pending".
5. Backend HTTP tests use test doubles for DB; real Postgres transaction/concurrency tests begin in Phase 1 once the test DB exists.
6. Rate limiting is per-instance in memory; adequate for a single persistent host, must be shared-store if scaled horizontally.

## Verification instructions
```bash
# From repo root
npm run validate:sql
cd backend && pip install -r requirements.txt && python3 -m pytest -q
cd ../mobile && npm install && npm run typecheck && npm test
npx expo export --platform android --output-dir /tmp/laundydesk-export
```
With credentials configured, apply migrations + seed, start `uvicorn`, confirm `/health` returns 200, and sign in on an EAS preview build.

## Visual assets
Brand icon `mobile/assets/icon.png`, splash `mobile/assets/splash.png`, logo `mobile/assets/logo.svg` (deterministic generator: `mobile/assets/generate_brand.py`).

## Approval gate
Phase 1 (Order Creation) begins only after explicit project-owner approval of this report and provisioning of Supabase access.

---

## Addendum — Live provisioning (2027-01-01, same day)

Owner supplied Supabase and GitHub access; the following is now **actually provisioned and verified** (not simulated):

| Item | Value / Result |
|---|---|
| Supabase project | `LAUNDRY DESK` — ref `puslltboyumyanyhfjsz`, region `eu-west-1` (owner chose to reuse the existing project rather than create a duplicate) |
| Migrations applied | `0001_init.sql`, `0002_rls_and_functions.sql`, `seed.sql` — applied to the live database; 8 tables confirmed with `relrowsecurity = true` |
| Schema fix required | Supabase owns the `auth` schema, so helper functions moved to `public.laundydesk_current_user_id()` / `public.laundydesk_current_shop_id()`; migration + local SQL validator re-run (**PASS**) |
| Seed data | Shop `Shivaay Laundry & Dry Cleaners`, token counter `0`, `token_max 99999` |
| Public signup | **Disabled** via Auth config |
| Owner account | `Owner.shop@gmail.com` created in Supabase Auth (`email_confirm=true`, UUID `adde4c53-…`) and linked in `shop_members` as `owner` |
| End-to-end auth proof | Real password grant against Supabase Auth → JWT → FastAPI JWKS verification → RLS context → `GET /me` returned the real shop, receipt header and `role: owner` |
| Live health | `GET /health` → `200 {"status":"ok","database":"ok"}` against the Supabase database |
| Git repository | `github.com/onepluskunal8542-boop/LAUNDRY-PROJECT` (branch `main`); secret scan before push found no `.env`, keystore or key files |
| Secrets handling | `backend/.env` and `mobile/.env` are git-ignored and untracked; the service-role key is never used at runtime by the API |

Remaining in this step: backend must be reachable over public HTTPS (Render deploy in progress), then the app must be built and the API URL wired into `mobile/.env`.
