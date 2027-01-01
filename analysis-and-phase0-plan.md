# LaundryDesk — Technical Analysis & Phase 0 Execution Plan

**Document status:** Planning / Analysis only — **no application code, database, or cloud resources have been created.**
**Prepared:** 2027-01-01
**Scope:** Repository & environment audit, specification analysis, target architecture, Phase 0 plan, gating decisions. Phases 1–6 are **not** to begin until project-owner approval.

---

## 1. Executive Summary

The specification is a coherent, business-focused PRD for a single-shop, token-centric Android laundry management application. Its core strengths are a clear workflow (token → order → WhatsApp receipt → search → payment → closure), explicit data-integrity rules (atomic server-side tokens, DB-calculated balances, immutable payment history), and sensible commercial handover requirements.

However, **four material blockers** prevent delivering the required "signed release APK connected to a deployed backend and persistent cloud database" from this environment alone:

1. **No cloud credentials.** No Supabase project, URL, keys, or authenticated Supabase CLI/API token exist in the environment (`https://api.supabase.com/v1/projects` → 401). No production database or Supabase Auth can be provisioned or deployed without owner-provided access.
2. **No Android build credentials or SDK.** There is no Android SDK, Gradle, ADB, Expo/EAS token, or signing keystore. A signed release APK requires either EAS cloud build credentials or a local SDK installation plus a keystore.
3. **No physical Android device.** Real-device verification (installation, keyboard, WhatsApp handoff, offline behaviour, restart persistence) cannot honestly be performed here. It must be scheduled with the owner's device or documented as unverified.
4. **Hosting decision unresolved.** The connected Vercel account (Hobby plan, one unrelated existing project `writewise` — must not be touched) is available, but Vercel's serverless Python runtime is a poor fit for a transactional FastAPI + PostgreSQL backend compared with a persistent Python host (Render/Railway/Fly). A decision is needed.

**Recommendation:** Approve Phase 0 with owner-provided Supabase and Expo/EAS access, then proceed phase-by-phase with explicit sign-off gates. All other phases remain unstarted.

---

## 2. Repository & Environment Audit

### 2.1 Repository
| Check | Result |
|---|---|
| `/home/user` contents | Empty. No `LaundryDesk/` repo, no existing code, no Git history, no migrations |
| Working directory | `/home/user`, writable |
| Disk / RAM | 20 GB available / 1.9 GB RAM (no swap) |

**Conclusion:** Greenfield build. Rule "inspect existing project / preserve working code" is satisfied — there is nothing to preserve, and no other project will be modified.

### 2.2 Toolchain (verified)
| Tool | Version / Status |
|---|---|
| Node / npm | v20.20.2 / 10.8.2 |
| Python / pip | 3.13.18 |
| Java (JDK) | 21.0.13.1 |
| Git | 2.47.3 |
| `psql` client | Present; **no local PostgreSQL server**, no Docker |
| Python packages preinstalled | `pydantic 2.14.4`, `pytest 9.0.3`, `httpx 0.28.1` (FastAPI, Uvicorn, SQLAlchemy/psycopg, PyJWT still to be installed) |
| Android SDK / Gradle / ADB | **Absent** (`ANDROID_HOME` unset) |
| Supabase CLI / EAS CLI | **Absent** |
| Network | Outbound HTTPS works: npm registry 200, PyPI 200, expo.dev 200, supabase.com 200, github.com 200, api.supabase.com 401 (unauthenticated) |

### 2.3 Connected apps
- **Vercel:** enabled, authenticated as `onepluskunal8542@gmail.com` (Hobby plan). One existing unrelated project `writewise` exists; LaundryDesk must use a separate project if Vercel is chosen, and `writewise` must remain untouched.
- **Supabase:** not connected as an app connector; API is reachable but unauthenticated.

---

## 3. Specification Analysis

### 3.1 What is well specified
- Single-identifier workflow (token) with physical cloth tags unchanged — low operational friction for the shop owner.
- Atomic, sequential, non-reused 5-digit token allocation with DB-level uniqueness — correct approach.
- Database-calculated balances from immutable payment rows, idempotency keys, explicit closure rules — strong financial integrity.
- Shop-scoped data isolation via `shop_id`, UUID keys, NUMERIC money, check constraints, deletion restrictions — sound schema foundations.
- Cloud-first stance: no offline token allocation and no silent queuing of financial writes — avoids the worst class of data loss.
- WhatsApp is click-to-chat with manual send, no false delivery claims — realistic and compliant.
- Explicit non-goals for v1 (no employee roles, no multi-branch, no subscriptions, no payment gateway, no item-wise pricing) keep scope contained.

### 3.2 Contradictions, ambiguities and required interpretations

| # | Issue in spec | Analysis / recommended resolution |
|---|---|---|
| A1 | Receipt template hardcodes `SHIVAAY LAUNDRY & DRY CLEANERS`, while §5/§7/§16 require configurable shop name and "do not hardcode shop details" | Keep the exact template as the **default seed value** in `shop_settings.receipt_header` for the initial shop only. Render from DB settings on every receipt; never hardcode in mobile code. |
| A2 | Supabase Auth + RLS + FastAPI backend using service-role DB access | If the backend connects as `service_role`/DB superuser, RLS is bypassed and only application-level `shop_id` filters protect data. Recommended: runtime DB role is a **least-privilege role** with RLS enforced; each request transaction sets `SET LOCAL request.jwt.claims` and `SET LOCAL ROLE authenticated`, so policies using `auth.uid()` apply even to backend queries. `service_role` is restricted to offline admin/seed scripts only. |
| A3 | Token preview ("next expected token") vs "do not allocate merely by opening the form" | Provide a read-only `GET /orders/next-token-preview` that reads the counter without locking. It is explicitly labelled an estimate; concurrent creations may change it. The authoritative token is returned only by `POST /orders`. |
| A4 | Token exhaustion / rollover after 99999 | Define `token_max = 99999` in `shop_settings`; allocation raises `TOKEN_EXHAUSTED` rather than overflowing or reusing. No rollover in v1. |
| A5 | Customer reuse key not specified | Reuse customers per shop on normalized E.164 mobile (`UNIQUE(shop_id, phone_e164)`). Name/notes updated only on explicit owner confirmation, to avoid overwriting returning-customer records silently. |
| A6 | Overpayment behavior not specified | Reject `amount > remaining_balance` with a clear validation error (`OVERPAYMENT`). v1 has no refund/credit ledger; allowing overpayment would create unrepresentable state. |
| A7 | Payment idempotency scope | `UNIQUE(shop_id, idempotency_key)` plus stored response/result for replay. Key generated once per user payment attempt on the client (UUID v4) and reused on retry; server serializes via `SELECT ... FOR UPDATE` on the order row. |
| A8 | Currency handling (INR) across JS/Python/Postgres | Store `NUMERIC(12,2)` in Postgres and `Decimal` in Python; pass money as **decimal strings** in JSON (never JSON floats). Mobile formats with `Intl.NumberFormat('en-IN')`; optionally compute client-side display with integer paise. Server always recomputes balance. |
| A9 | Date/time semantics for "Today's orders" and expected delivery | Shop timezone default `Asia/Kolkata` in `shop_settings`. Received/closed/payment timestamps `TIMESTAMPTZ`; expected delivery a calendar `DATE`. Dashboard "today" computed in shop timezone on the server. |
| A10 | WhatsApp handoff verification | `https://wa.me/<digits>?text=<encoded>` via Android intent. App can confirm only that it **opened** the handoff, never that a message was sent. Optional manual `receipt_sent_at` timestamp is set by owner action, not by delivery inference. |
| A11 | UPI QR image storage & signing | Store optional QR object in Supabase Storage under `shop-qr/<shop_id>/...`, controlled by Storage RLS; serve short-lived signed URL to backend/app. UPI payment remains manual confirmation only. |
| A12 | API rate limiting on serverless hosts | In-memory rate limiting is unreliable across ephemeral instances. If persistent host (Render/Railway/Fly) is used, a middleware limiter is adequate for v1; if Vercel serverless is used, a Postgres-backed limiter is required. |
| A13 | "Supabase Storage / Shop QR images" vs "Expo Image Picker where necessary" | Only needed for QR upload in shop settings. Defer to Phase 4 unless owner wants settings UI in Phase 0. |
| A14 | Session restoration & no public signup | Owner account provisioned out-of-band via Supabase Dashboard/Admin API; `shop_members` maps Supabase `auth.uid()` → `shop_id`. App has no registration screen. Password reset uses Supabase reset email. |
| A15 | APK distribution "Direct APK installation" on Android 13+ | Requires signing with a stable upload/release keystore and `minSdkVersion` aligned to Expo SDK; install needs "Install unknown apps" permission guidance in the owner guide. |

### 3.3 Risk register

| Risk | Impact | Mitigation |
|---|---|---|
| Cloud credentials unavailable | Blocks live DB, Auth, deployment, APK end-to-end | Owner supplies Supabase org/project + Expo/EAS account access (gating decision) |
| Serverless cold starts / connection limits | Timeouts, flaky token allocation, broken rate limits | Prefer persistent FastAPI host; use Supabase pooler (transaction mode) and short transactions |
| Concurrent order creation | Duplicate or skipped tokens | `FOR UPDATE` on `shop_token_counters`, single transaction, `UNIQUE(shop_id, token_number)` backstop; concurrency test in Phase 5 |
| Unauthorized cross-shop access (IDOR) | Customer data leak | `shop_id` derived from verified JWT → `shop_members` only, never from client payload; RLS enforced with `SET LOCAL ROLE` |
| Accidental financial write on unstable network | Double payment / duplicate order | Idempotency keys on `POST /orders` and `POST /orders/{id}/payments`; no offline queuing; explicit error UI |
| Client-side money math drift | Wrong balances | Decimal strings; server is sole authority; tests for multi-payment arithmetic |
| Real-device testing unperformed | Undetected UX/intent bugs | Explicit device test plan; never claim verified without evidence |
| Uncontrolled secrets | Compromise of customer data | `.env.example` only, `.gitignore` before first commit, no keys in APK/docs/handover, EAS env for build config |

---

## 4. Target Architecture

### 4.1 System topology

```
Android APK (React Native / Expo, TypeScript)
   |  HTTPS  (Bearer Supabase access JWT)
   v
FastAPI backend  (Pydantic v2, SQLAlchemy 2.x / psycopg 3)
   |  JWT verification via Supabase JWKS (RS256/ES256)
   |  Transaction-scoped RLS: SET LOCAL request.jwt.claims + SET LOCAL ROLE authenticated
   v
Supabase PostgreSQL  (migrations, RLS, atomic token function, NUMERIC ledger)
   |
   +-- Supabase Auth (owner email/password + password reset; no public signup)
   +-- Supabase Storage (shop UPI QR images, RLS-protected)
   +-- WhatsApp click-to-chat (wa.me handoff; manual send by owner)
```

**Mobile-to-Supabase decision:** The app uses `supabase-js` with the **publishable anon key** (not a secret) for sign-in, session refresh, and password reset, and sends the resulting access token as `Authorization: Bearer` to FastAPI. **The service-role key never enters the APK**; it is used only in server-side admin/seed scripts. This preserves Supabase's managed token rotation and makes `auth.uid()` available for RLS.

### 4.2 Database design (PostgreSQL / Supabase)

Core tables per spec, plus two supporting tables required by mechanics:
- `shops`, `shop_settings`, `customers`, `orders`, `order_items`, `payments` (required entities)
- `shop_token_counters` (row-level lock target for atomic token allocation)
- `shop_members` ( Supabase `auth.uid()` → `shop_id` ownership mapping; single `owner` in v1 )

Key constraints and indexes:
- All PKs `UUID DEFAULT gen_random_uuid()`.
- Every shop-scoped table carries `shop_id UUID NOT NULL REFERENCES shops(id) ON DELETE RESTRICT`.
- `UNIQUE(shop_id, token_number)` with `CHECK (token_number BETWEEN 1 AND 99999)`.
- `UNIQUE(shop_id, phone_e164)` on `customers`; `UNIQUE(shop_id, idempotency_key)` on `payments`.
- Financial columns `NUMERIC(12,2) CHECK (> 0)`; `order_items.quantity INTEGER CHECK (> 0)`.
- Closure invariant: `(status = 'CLOSED' AND closed_at IS NOT NULL) OR (status = 'OPEN' AND closed_at IS NULL)`.
- `ON DELETE RESTRICT` everywhere historical business data is referenced; no hard deletes of orders/customers/payments in v1.
- Indexes: `(shop_id, status, received_at DESC)`, `(shop_id, customer_id)`, `(shop_id, expected_delivery_date)`, `(order_id, created_at)` on payments, trigram/ILIKE-friendly index on `customers(shop_id, lower(full_name))` (pg_trgm optional).
- Balances computed by view/query: `total_received = SUM(payments.amount)`, `remaining_balance = estimated_total - total_received`. Never stored as a mutable client-supplied column.

**Atomic token allocation (inside the order-creation transaction):**
```sql
-- shop_token_counters(shop_id PK, last_token INT DEFAULT 0 CHECK (last_token BETWEEN 0 AND 99999))
INSERT INTO shop_token_counters (shop_id, last_token)
VALUES (p_shop_id, 0) ON CONFLICT (shop_id) DO NOTHING;

SELECT last_token + 1 INTO v_token
FROM shop_token_counters WHERE shop_id = p_shop_id FOR UPDATE;

-- check against shop_settings.token_max (99999), else RAISE EXCEPTION 'TOKEN_EXHAUSTED'
UPDATE shop_token_counters SET last_token = v_token, updated_at = now()
WHERE shop_id = p_shop_id;
```
`FOR UPDATE` serializes concurrent callers; the `UNIQUE(shop_id, token_number)` constraint is the final integrity backstop. Any failure in customer/order/items/advance-payment insertion rolls back the counter increment with the transaction.

**Migrations:** numbered SQL files in `database/migrations/` (`0001_init.sql`, `0002_rls_policies.sql`, `0003_functions.sql` or consolidated `0001_init.sql` + `0002_rls.sql`), mirrored into `database/schema.sql`; `database/seed.sql` inserts only the initial shop, settings (with `SHIVAAY LAUNDRY & DRY CLEANERS` as configurable default), and counter row — no sample customers/orders.

### 4.3 Backend (FastAPI)

Modules under `backend/app/`: `core/` (config, logging, security/JWKS, rate limiting, errors), `dependencies/` (auth → `shop_id`, DB session), `schemas/` (Pydantic request/response models), `services/` (orders, tokens, customers, payments, receipts, dashboard), `routers/` (health, auth/me, settings, orders, payments, dashboard, export), `models/` (SQLAlchemy ORM), `main.py`. Tests in `backend/tests/` with a real PostgreSQL test database (local Postgres installed for CI/dev; no mocks of DB transactions).

**API surface (v1):**
| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | Liveness + DB connectivity check |
| GET | `/me` | Authenticated shop profile + settings |
| PATCH | `/settings` | Shop name, receipt header/footer, UPI ID |
| GET | `/orders/next-token-preview` | Non-allocating preview |
| POST | `/orders` | Atomic order creation (Idempotency-Key header) |
| GET | `/orders` | Search by token / mobile / name; status & cursor pagination |
| GET | `/orders/{id}` | Order detail + items + payments + DB-calculated balance |
| POST | `/orders/{id}/payments` | Cash/UPI confirmation, idempotent, balance-checked |
| POST | `/orders/{id}/close` | Idempotent closure, requires zero balance |
| POST | `/orders/{id}/receipt-sent` | Optional manual WhatsApp-sent tracking |
| GET | `/orders/{id}/receipt` | Server-rendered WhatsApp `wa_url` + text |
| GET | `/dashboard` | Real counts & recent orders |
| GET | `/exports/orders` | Owner data export (CSV/JSON) |

Error envelope: `{ "error": { "code": "...", "message": "Owner-friendly text", "details": ... } }` with structured JSON logs (no tokens, phone numbers, or secrets in logs). OpenAPI auto-docs at `/docs`.

### 4.4 Mobile (Expo / React Native / TypeScript)

- **Navigation:** Expo Router with typed routes: `(auth)/login`, `(app)/home`, `(app)/orders/new`, `(app)/orders/created`, `(app)/orders/search`, `(app)/orders/[id]`, `(app)/orders/[id]/payment`, `(app)/orders/[id]/closed`, `(app)/settings`.
- **State & data:** TanStack Query for server state (no local fake data), React Hook Form + Zod for forms, Expo SecureStore + `supabase-js` for session persistence/restoration.
- **Design system (`constants/theme.ts`, `components/`):** Navy `#142B4F` primary, white/light neutral surfaces `#F7F8FA`, restrained success green `#1F8A5B`, consistent 12–16px radii, 8px spacing scale, high-contrast primary buttons, no decorative gradients. Typography: system Roboto on Android with clear weight/scale tokens. Token display in monospace/tabular numerals (`00001`).
- **Usability:** numeric keyboards for phone/.amount/quantity, `KeyboardAvoidingView`, `SafeAreaView`, Android back-button handling via router, loading/empty/error states with retry, network-unavailable banner, disabled submit while in flight, INR formatting.
- **WhatsApp:** `Linking.openURL(wa_url)` from server-rendered receipt; on failure show "WhatsApp could not be opened" + copy-message fallback; never claim delivery.

### 4.5 Security & reliability controls
- Owner provisioning only; no public `/signup`; Supabase Auth password reset enabled.
- JWT verification (signature, issuer, audience, expiry); `shop_id` resolved server-side from `shop_members`; all queries scoped by `shop_id` **and** RLS.
- HTTPS everywhere; CORS allowlist; basic rate limiting on auth and write endpoints; security headers.
- Secrets in hosting env vars / EAS secrets only; `.gitignore` excludes `.env*`, keystores, `google-services.json`, build outputs.
- Idempotency keys on order creation and payments; transaction-scoped row locks; timeouts and bounded retries for transient network/DB errors only (never blind retry of non-idempotent writes).
- Backups: Supabase managed backups + documented scheduled `pg_dump` export procedure and restore runbook (Phase 5).

### 4.6 Test strategy
- **Backend (pytest):** auth/JWKS rejection, shop ownership & cross-shop IDOR, customer reuse, order creation, sequential & **concurrent** token allocation, duplicate prevention, item persistence, advance payment, partial payments, idempotency replay, balance math, closure and duplicate closure, overpayment rejection. Real Postgres, transactional fixtures.
- **Mobile:** automated unit/component tests for validation, receipt URL encoding/phone normalization, balance/INR formatting, and navigation/session restoration where feasible; manual UI checklist per phase.
- **Real device (owner-provided):** install, launch, small/large screens, keyboard, WhatsApp handoff, airplane mode & recovery, app restart, second-device retrieval. **Will be reported as "not yet performed" until actually executed.**

### 4.7 Hosting options

| Option | Fit | Notes |
|---|---|---|
| **Render / Railway / Fly + Supabase** *(recommended)* | Best | Persistent Python process, straightforward FastAPI deployment, reliable WebSockets/long-lived pool, simple health checks, free/low-cost tier to start |
| Vercel Hobby (Python serverless + Mangum) | Workable with caveats | Already connected; HTTPS endpoint provided with no domain purchase; but cold starts, serverless execution limits, Postgres-backed rate limiting needed, and no persistent DB on Vercel (still Supabase). Separate new project only; do not touch `writewise`. |
| EAS Build + direct APK | Required | Expo cloud build produces signed release APK without local Android SDK; needs Expo account + EAS token + keystore (EAS-managed or uploaded) |

---

## 5. Phase 0 — Architecture & Foundation (Only phase authorised to plan now)

**Goal:** Verified project skeleton, design system, auth foundation, DB migrations for the foundation schema, initial navigation, Android build configuration, and a test build — with live Supabase and a deployed health-check API if credentials are supplied.

### 5.1 Deliverables
1. Repository `LaundryDesk/` in exact spec structure (`mobile/`, `backend/`, `database/`, `docs/`, `README.md`), `.gitignore` first, Git initialized.
2. `database/migrations/0001_init.sql` + `0002_rls.sql`, `database/schema.sql`, `database/seed.sql` (shop/settings/counter only).
3. FastAPI skeleton: config, structured logging, `/health`, JWKS auth dependency, `shop_members` resolution, error envelope, CORS, rate-limit middleware skeleton, `.env.example`.
4. Expo/TypeScript skeleton: Expo Router navigation shell, theme/design tokens, login screen wired to Supabase Auth (no fake login), session restoration via SecureStore, API client with Bearer injection and error handling.
5. Branding: LaundryDesk logo/app icon, splash screen, adaptive icon config, brand tokens.
6. `docs/architecture.md`, `docs/setup.md`, `docs/api.md` (initial), `docs/deployment.md` (initial draft), `README.md`.
7. Phase 0 verification: backend pytest smoke tests + a build attempt (debug APK locally if SDK installed, or EAS build if credentials provided).

### 5.2 Execution sequence
1. Confirm owner decisions (§7) and receive credentials.
2. Initialize Git repo, `.gitignore`, directory layout, dependency manifests (`requirements.txt`, `package.json`, `app.json`, `eas.json`, `tsconfig.json`).
3. Write SQL migrations and apply to Supabase (via `psql` with pooler/direct URL or Supabase CLI). Verify constraints, indexes, RLS policies.
4. Implement FastAPI core + `/health` + auth dependency; deploy to chosen host; verify HTTPS `/health` and JWT rejection of unauthenticated requests.
5. Provision initial owner in Supabase Auth + `shop_members`; verify real login via API from mobile.
6. Scaffold Expo Router screens, design system, branded icon/splash; wire real login/session restoration/logout.
7. Run tests; produce Phase 0 report (implemented files, migrations, actual test results, build status, limitations, verification steps, screenshots if available).

### 5.3 Phase 0 acceptance criteria
- `GET https://<deployed-host>/health` returns 200 with DB connectivity OK.
- Unauthenticated call to any business endpoint returns 401; valid owner JWT resolves to exactly one `shop_id`.
- SQL migrations applied cleanly; `UNIQUE(shop_id, token_number)`, RLS policies, and `shop_token_counters` verified.
- Owner can log in on a real Android build and session survives app restart; logout works.
- No mock data, no hardcoded credentials, no public signup, no secrets in repo/APK.
- Phase 0 report delivered for approval before Phase 1.

### 5.4 What Phase 0 deliberately does **not** include
Order creation, token allocation endpoint, search/history, WhatsApp receipt, payments, closure, dashboard statistics, UPI QR upload — these are Phases 1–4 and require separate sign-off.

---

## 6. Phase Roadmap (gated)

| Phase | Scope | Gate before next phase |
|---|---|---|
| 1 | Order creation, catalogue, atomic token allocation, advance payment | Owner tests live order creation & token uniqueness |
| 2 | Token/phone/name search, order detail, history, open/closed filters | Owner validates retrieval & historical records |
| 3 | Server-rendered WhatsApp receipt, click-to-chat, manual sent tracking | Owner verifies real handoff on device |
| 4 | Cash/UPI payments, QR display, partial payments, closure | Owner validates multi-payment balance & closure |
| 5 | Hardening, automated test suite, backups, real-device testing | All critical tests passed or explicitly documented |
| 6 | Production deploy, signed release APK, docs & client handover package | Final acceptance criteria 1–28 verified |

---

## 7. Owner Decisions (recorded 2027-01-01) & Access Required

| Decision area | Owner selection | What is needed to execute |
|---|---|---|
| Supabase | **Create a new project under the owner's account** | Supabase Management API personal access token (with project-creation permission) or Supabase CLI login credentials; billing/org selection if prompted; then URL, anon/publishable key, DB connection string, and one-time service-role key for seed/admin scripts |
| Backend host | **Persistent Python host** (Render / Railway / Fly) | Account access/token for the chosen host, plus deployment env vars (Supabase URL + DB URL + keys) |
| APK build | **Expo/EAS credentials** | `EXPO_TOKEN` (or `eas login`), Expo account ownership, and keystore choice (EAS-managed credentials or an uploaded release keystore) |
| Real-device verification | **Record as pending** | No device testing will be claimed; the owner-facing device checklist will be included in the handover and test report as "pending owner execution" |

**Still required before Phase 0 implementation begins:** explicit owner approval of this plan + the access items above. Until then, no code, cloud resources, or builds have been created.

---

## 8. Honest Status Statement

- **Completed:** Repository/environment inspection, toolchain verification, connected-app check, full specification analysis, architecture design, Phase 0 plan.
- **Not started:** Any code, migrations, cloud provisioning, deployment, builds, or tests.
- **Not verifiable here right now:** Live Supabase deployment, signed release APK generation, physical Android device behaviour, WhatsApp handoff. No claims of completion or device testing are made.
