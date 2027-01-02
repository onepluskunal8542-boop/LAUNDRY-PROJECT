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

## Addendum 2 — Hosted backend and signed APK (verified)

### Hosted backend (Render, free plan)
- URL: `https://laundydesk-api.onrender.com` (region Frankfurt, root `backend/`, `uvicorn`, health check `/health`, `render.yaml` blueprint)
- `GET /health` → **200** `{"status":"ok","database":"ok"}` (live Supabase Postgres)
- Real Supabase password grant → `GET /me` → **200** with shop `Shivaay Laundry & Dry Cleaners`, `role: owner`
- Unauthenticated → **401** `MISSING_TOKEN`; tampered JWT → **401** `INVALID_TOKEN`
- Free instance sleeps after ~15 min idle (30–50 s cold start) — upgrade to Starter before daily shop use.

### Signed APK (EAS Build)
- Expo account `kunal1622`, project `@kunal1622/laundydesk` (`projectId 0bb2495b-39cf-4a64-b740-646274d93935`)
- Build: `d9cd9338-15c7-4e1c-879e-c78c93ae423d`, profile `preview`, **status FINISHED**
- Artifact: `https://expo.dev/artifacts/eas/96_gQTvMmSnLcu0o2Zf6aVEA25bLy3t5w_S7WY-dDaM.apk` (local copy `release/laundydesk-0.1.0-preview.apk`, 92 MB)
- SHA-256: `88664280715dc35a4b428e051f49b2f357c338546acbed6d87de4256abf07edc`
- Verified with androguard: package `com.laundydesk.app`, versionName `0.1.0`, versionCode `1`, minSdk 24, targetSdk 36, **APK Signature Scheme v2 signature present**, signer certificate SHA-256 `8537e4e4db53fbd3d02b9c47119c5bcc236af4c0842d3f5d1c23dd3089970a81`, valid to 2054-05-20
- Keystore is EAS-managed (generated during this build) — back it up via `eas credentials` before relying on app updates.
- `eas.json` corrected: unsupported `nodeVersion` keys removed (EAS schema validation error).

### Updated environment
`mobile/.env` → `EXPO_PUBLIC_API_BASE_URL=https://laundydesk-api.onrender.com` (git-ignored). Mobile typecheck PASS, 7 unit tests PASS after the change.

### Still not performed (honest status)
- Installation on a physical Android device — **not performed**; owner accepted device testing as pending.
- No Play Store publishing (internal-distribution APK only).
- Phase 1 order lifecycle features remain unimplemented by design.

## Addendum 3 — Frontend verification (visual proof)

The APK is a real React Native UI, not a shell. Screens rendered from the same codebase and captured in `docs/screenshots/`:

| Screenshot | Screen | Verified behaviour |
|---|---|---|
| `01-login.png` | Owner sign in | Branded mark, tagline, email/password fields, primary CTA, reset link |
| `02-login-validation.png` | Login validation | Empty submit shows "Enter a valid email address." / "Password must be at least 8 characters." |
| `03-reset-password.png` | Reset password | Email field, send-link action, back navigation |
| `04-home-authenticated.png` | Home (signed in) | Real login → real Supabase JWT → hosted API → live shop card "Shivaay Laundry & Dry Cleaners", owner email, `INR · Asia/Kolkata` |

Method: `expo export --platform web` served locally, driven by headless Chromium (Playwright), with the owner account and the deployed API — no mocked responses.

Supporting change: session storage moved to `services/secureStorage.ts` (native, Expo SecureStore) with a `secureStorage.web.ts` browser fallback, so the same UI can be reviewed in a browser. **Android builds continue to use SecureStore**; the web file is never bundled into the APK. Typecheck PASS, 7 unit tests PASS after the change.

Also corrected: backend CORS allowlist now includes the local review origins (`render.yaml`), redeployed automatically.

**Scope reminder:** these four screens are the full Phase 0 surface. Order creation, token preview, search, payments, closure, WhatsApp receipt and dashboard screens do **not exist yet** — they belong to Phases 1–4 and will be built after owner approval.

## Defect found and fixed after first install attempt

**Symptom (owner, on device):** "Unable to load — No internet connection" after signing in.

**Root cause:** EAS uploads the repository using `.gitignore` rules, and `mobile/.env` is intentionally git-ignored. The first APK therefore shipped with **no** `EXPO_PUBLIC_*` values (verified by extracting `assets/index.android.bundle` and finding no API URL, no Supabase URL, no anon key). The app had no backend address, so every request failed and surfaced as a network error.

**Fix:** public runtime values moved to EAS environment variables (`eas env:create`, visibility `plaintext`) for both `preview` and `production`. Rebuild `33441947-0be2-4fc4-b601-8e2e5b8e7e95` **FINISHED**, and the new bundle was verified to contain `laundydesk-api.onrender.com`, the Supabase URL and the anon key — and to contain **no** `service_role` string.

**Prevention:** `scripts/check-env.mjs` runs as the `eas-build-post-install` hook and fails the build when required public config is missing or still a placeholder. Verified both ways locally (exit 1 without env, exit 0 with env).

New artifact: `release/laundydesk-0.1.0-preview.apk` (92 MB), SHA-256 `45ea499c…c280b21`.

## Defect found and fixed after web-preview review

**Symptom (owner, web preview):** "Unable to load — No internet connection" right after signing in.

**Investigation:** CORS was verified correct from e2b-style preview origins (`preflight 200`, `access-control-allow-origin` returned). The real cause was two compounding client-side flaws:
1. `requestTimeoutMs` was 15 s, while a sleeping Render free instance needs 30–50 s to wake → every first request aborted.
2. `friendlyErrorMessage` mapped **any** status-0 error (including timeouts and CORS rejections) to "No internet connection", so a waking server looked like a dead connection.

**Fix:**
- Client timeout raised to 60 s.
- Timeouts now report "The server is taking longer than usual to respond. It may be starting up — please try again."
- Network failures report "Unable to reach the server…" instead of a false "no internet" claim.
- One automatic retry for transient timeout/network errors on read-only (GET) requests. Financial writes are **not** retried silently.
- `.github/workflows/keep-warm.yml` pings `/health` every 10 minutes so the free instance does not sleep; removable after upgrading to a paid always-on plan.

**Verified after fix:** web preview login → shop card rendered in **2.6 s**; unit tests updated (7 pass) and typecheck clean.
