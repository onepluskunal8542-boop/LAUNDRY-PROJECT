# LaundryDesk — SaaS transformation: architecture audit & implementation plan

Date: 2027-01-02 · Scope: the master prompt (Parts 1–18) against the code that is live today.
Status of this document: **Phase 1 (audit) complete. No code changed yet.**

---

## 1. Executive summary

The prototype is a **single-tenant, single-role** application: one shop, one `owner` role,
8 tables, 20 endpoints, 5 screens. The master prompt asks for a **multi-business platform**
with three roles (developer / owner / employee), controlled provisioning, per-role analytics,
a dedicated payment window, two WhatsApp templates, audit logging and monitoring.

Verdict: **the foundation is reusable.** Data model, token allocation, idempotency, RLS scoping
and the order/payment APIs can be extended in place. Nothing needs to be rebuilt and no
production data needs to be deleted. The big new pieces are (a) the role/membership model,
(b) account provisioning, (c) the developer console, (d) monthly analytics, (e) audit +
monitoring, (f) the payment window and WhatsApp templates.

Two decisions in the prompt reverse earlier instructions, which I am treating as intentional:
- v1 was explicitly **single-owner, no employee/role features** → now three roles.
- Navigation was locked to **Home / Orders / Settings only** → now role-specific dashboards
  and a developer console.

---

## 2. What exists today (verified by inspection, not from memory)

### 2.1 Database — project `puslltboyumyanyhfjsz` (Supabase, free plan, eu-west-1)

| Table | Columns (actual) | Notes |
| --- | --- | --- |
| `shops` | id, name, slug, currency, timezone, created_at, updated_at | 1 row: Shivaay Laundry & Dry Cleaners (`2bb1f638…`) |
| `shop_members` | id, shop_id, user_id, role, created_at | 1 row, role = `owner`; **no status/active flag** |
| `shop_settings` | shop_id, receipt_header, receipt_footer, upi_id, upi_qr_storage_path, token_max, **upi_qr_image bytea**, upi_qr_image_mime, upi_qr_image_updated_at | QR image already persisted in Postgres (not Storage) |
| `customers` | id, shop_id, full_name, phone_e164, phone_display, notes | 8 rows |
| `orders` | id, shop_id, token_number, customer_id, status, estimated_total, received_at, expected_delivery_date, closed_at, receipt_sent_at, notes, **created_by**, updated_at, idempotency_key | 8 rows; no `closed_by`, no separate `collection_date` |
| `order_items` | id, shop_id, order_id, item_name, quantity, sort_order | **no `price` column** |
| `payments` | id, shop_id, order_id, amount, method, idempotency_key, **recorded_by**, created_at, note | 9 rows; no `payment_status`, no `transaction_reference` |
| `shop_token_counters` | shop_id, last_token, updated_at | atomic token allocation |
| view `order_financials` | order_id, shop_id, estimated_total, total_received, remaining_balance | server-computed balances |

Security facts:
- RLS **enabled on all 8 tables**; every policy is scoped through `laundydesk_current_shop_id()`
  (derived from the JWT claim + `shop_members`), so cross-shop reads are already impossible.
- `allocate_order_token()` runs in the same transaction as order creation → concurrency-safe.
- Backend authenticates the Supabase JWT itself (`SUPABASE_JWT_SECRET`), then applies the RLS
  context to the session — so RLS is enforced **in addition to** API checks, not instead of them.
- Backend database role is `postgres`; there is **no** `SUPABASE_SERVICE_ROLE_KEY` in the
  backend environment today (needed later for account provisioning — see §7).

### 2.2 Backend (`backend/`, FastAPI + SQLAlchemy 2)

Endpoints (20): `GET /health`, `GET /me`, `GET/PATCH /settings`,
`POST/GET/DELETE /settings/upi-qr-image`, `GET /dashboard`,
`GET /orders/next-token-preview`, `POST /orders`, `GET /orders`,
`GET /orders/{id}`, `GET /orders/{id}/receipt`, `POST /orders/{id}/receipt-sent`,
`GET /orders/{id}/upi-qr`, `GET /orders/{id}/upi-link`,
`POST /orders/{id}/payments`, `POST /orders/{id}/close`.

Strengths to preserve: idempotency keys on orders and payments, overpayment rejection,
zero-balance closure rule, error envelope with request id, rate limiting, phone normalisation,
`settings_router` alias, 28 tests.

Gaps: one receipt template only; dashboard returns today-only figures; no role checks beyond
"is a member of this shop"; no monthly aggregates; no audit/monitoring endpoints; no
provisioning endpoints; no staff list.

### 2.3 Mobile (`mobile/`, Expo SDK 58, RN 0.88, expo-router, TanStack Query, RHF + Zod)

Screens: login, reset-password, Home (dashboard), Orders (search + filter), New order,
Order details (with UPI QR + payment form), Settings (shop, UPI ID, QR upload, receipts,
diagnostics, sign out). Components: design system (Button, Field, Card, StatCard,
TokenBadge, OrderRow, SegmentedControl, ConfirmDialog, Banner/StateViews, UpiQrCard,
DiagnosticsCard, AppErrorBoundary). Released APK: **1.1.1** (versionCode 3, arm64+armv7,
53 MB). Reliability: error boundaries, global handler, diagnostics, CI templates, OTA +
rollback scripts.

Gaps vs prompt: no role awareness (every signed-in user sees the owner dashboard), no payment
window screen, no employee restrictions, no analytics screen, no WhatsApp Template B,
no developer surface, no realtime sync.

---

## 3. Gap matrix (requirement → today → planned action)

| # | Requirement (prompt part) | Today | Planned action | Effort |
| --- | --- | --- | --- | --- |
| 1 | Three roles DEV/OWNER/EMPLOYEE (P1) | only `owner` | **DONE (1.1.3)** — `shop_members.status/permissions`, `platform_admins`, `require_*` dependencies, RLS hardening | M |
| 2 | Developer console: businesses, accounts, global data, monitoring, audit (P1) | none | **DONE (1.1.3)** — `/dev/*` API + in-app developer screens (your D1 answer: same app, own account) | L |
| 3 | Controlled provisioning, no public signup (P2) | manual Supabase user + SQL link | **DONE (1.1.3)** — Admin API path + GoTrue-compatible direct path, both tested | M |
| 4 | Owner dashboard with monthly analytics (P2) | today-only dashboard | **DONE (1.1.3)** — `GET /analytics/monthly` + Collections card with monthly bars | M |
| 5 | Employee dashboard + restrictions (P3) | no roles | **DONE (1.1.3)** — employee home without money aggregates; analytics/settings refused server-side | M |
| 6 | Shared order system + realtime (P4) | shared within shop, polling | keep shared tables; add Supabase Realtime subscription or 15 s polling on open order | M |
| 7 | Atomic unique tokens (P4) | done (`allocate_order_token`) | keep, add regression test for 2 shops in parallel | S |
| 8 | Order mgmt incl. item prices, collection date (P5) | items have no price; `expected_delivery_date` only | add `order_items.price`, keep `expected_delivery_date` as the collection date (documented alias) | S |
| 9 | Payment window: two big options, huge QR (P6) | inline form on order detail | **DONE (1.1.2)** — `app/(app)/pay/[id].tsx`: summary header → CASH/UPI → confirm; QR 288 px square, uncropped | M |
| 10 | UPI: QR never auto-marks paid; manual verify (P6) | already manual | keep; UI states "Verify payment received" + confirm dialog | S |
| 11 | Owner QR management; employee read-only (P7) | works (Postgres bytea) | add role guard on upload/delete; keep storage (decision D2) | S |
| 12 | Payment maths, multiple payments, no duplicates (P8) | done (server-calculated + idempotency) | **DONE (1.1.2)** — `payment_status`, `confirmed_by`, `transaction_reference` added and populated | S |
| 13 | Closure rules + `closed_by` (P9) | closure at ₹0 only | **DONE (1.1.2)** — `orders.closed_by` recorded, balance rule kept | S |
| 14 | WhatsApp Template A (conditional advance, collection date) (P11) | generic receipt | **DONE (1.1.2)** — `backend/app/services/whatsapp.py`, advance line dropped at ₹0 | S |
| 15 | WhatsApp Template B (delivery + cumulative paid + combined methods) (P12) | absent | **DONE (1.1.2)** — `GET /orders/{id}/receipt?template=delivery`, 409 until the order is closed | S |
| 16 | Role-based payment permissions (P13) | implicit | permission dependency per endpoint + permission matrix table | M |
| 17 | UI/UX design system (P14) | done | reuse tokens/components for the new screens | — |
| 18 | Error handling & reliability (P15) | done + error boundaries | extend to payment window (no false success, timeouts, retries) | S |
| 19 | Mandatory QA incl. real APK (P16) | browser QA only | scripted QA matrix; device checks must be performed by the owner (honest limit) | M |
| 20 | Monitoring: errors, failures, audits (P1 D, P5) | server logs only | **DONE (1.1.3)** — `activity_logs`, `platform_audit_logs`, `error_events` + `/dev/monitoring` and `/dev/audit` | M |

Effort scale: S ≤ ½ day, M = 1–2 days, L = 3–5 days of focused work.

---

## 4. Proposed schema evolution (additive only)

Migrations `0006…0011`, each reversible, no destructive statement, all backfilled so the
existing rows keep working:

- **0006_role_model**: `shop_members.status` (`active|suspended`, default active),
  `shop_members.display_name`, `shop_members.permissions jsonb` (e.g.
  `{"can_verify_upi":true,"can_close_order":false}`), constraint on `role in
  ('owner','employee','developer')`, index on `(shop_id, role)`; new `platform_admins`
  (user_id pk, created_at, note).
- **0007_shop_profile**: `shops.business_contact`, `shops.address`, `shops.status`
  (`active|suspended`), `shops.created_by`; backfill contact from settings receipt header.
- **0008_audit**: `activity_logs` (shop_id, user_id, action, entity_type, entity_id, meta jsonb,
  created_at) + `platform_audit_logs` (developer_id, action, affected_shop_id, affected_user_id,
  meta, created_at); append-only, RLS: owner reads own shop, developer reads all, employees
  read none.
- **0009_payments**: `payments.payment_status` (`PAID` default, backfilled), `confirmed_by`
  (backfill from `recorded_by`), `transaction_reference`; drop nothing (keep `recorded_by`).
- **0010_orders**: `orders.closed_by`, `orders.closed_by_role`; `order_items.price numeric(10,2)`
  nullable; index `(shop_id, status, received_at)`.
- **0011_error_events**: `error_events` (id, shop_id, user_id, scope, message, context jsonb,
  created_at) for the monitoring surface; written by the API's exception handler.

`profiles` table: **not needed** — `auth.users` (Supabase) already holds email/phone; a view
`v_profiles` can expose name/email/status to the developer endpoint without duplicating data.

---

## 5. Permission model (backend-enforced, single source of truth)

| Capability | Developer | Owner | Employee |
| --- | --- | --- | --- |
| Create order / search / view details | inspect only | ✅ | ✅ |
| Record CASH payment | — | ✅ | ✅ |
| Verify UPI payment | — | ✅ | ✅ if `can_verify_upi` |
| Close order at ₹0 | — | ✅ | ✅ if `can_close_order` |
| Upload/replace/delete shop UPI QR | manage any | ✅ own shop | ❌ |
| Shop settings (name, receipts, UPI ID) | manage any | ✅ own | ❌ |
| Today's collection / monthly analytics | all shops | ✅ own | ❌ (403) |
| Staff list / staff activity | all shops | ✅ own | ❌ |
| Create/suspend accounts, suspend shops | ✅ | ❌ | ❌ |
| Stats, monitoring, audit logs | ✅ | own shop activity | ❌ |

Implemented as a `require_permission("payment.verify")` style dependency that reads the
membership row **from the database on every request** (never from a client-supplied role),
plus matching RLS policies as a second layer.

---

## 6. What the shopkeeper actually sees (UI plan)

- **Login** — unchanged; after sign-in the app calls `/me`, which now returns
  `{role, permissions, shop, settings}` and routes to the right home.
- **Employee Home** — New Order, Search Token, Today's orders, Open orders, Recent; **no**
  collection tiles, no analytics.
- **Owner Home** — existing dashboard **plus** "This month / last month collection" and a
  monthly trend chart (server-computed, business timezone).
- **Payment window** (new screen, reachable from order details and from a token search):
  header with token / customer / total / received / **outstanding in `amountLarge`**, then two
  big buttons CASH and UPI.
  - CASH → amount (pre-filled with outstanding, editable) → **CONFIRM CASH RECEIVED**.
  - UPI → the shop's QR rendered **square, ≥280 px, uncropped, white padding**, outstanding
    amount beneath, "SCAN THE QR CODE TO COMPLETE YOUR PAYMENT" + the staff-facing sentence →
    **VERIFY PAYMENT RECEIVED** (confirmation dialog). Missing QR → "UPI QR code has not been
    configured. Please contact the shop owner."
  - Success only after the server responds; failures show the real error and keep the form.
- **Order details** — adds "Share receipt on WhatsApp" (Template A) and, once closed,
  "Share delivery confirmation on WhatsApp" (Template B).
- **Developer** — separate surface (decision D1).

## 7. Decisions I need from you (they change the shape of the work)

- **D1 — Developer console surface.** A full developer console inside the Android APK makes the
  app heavier and mixes a shopkeeper tool with a platform tool. Options: (a) a hidden
  developer section inside the same APK, (b) a separate web console on Vercel (already
  connected, ₹0), (c) both, sharing the same API. My recommendation: **(b) first**, because
  it needs no APK rebuild and is safer for shopkeepers.
- **D2 — UPI QR storage.** The prompt says Supabase Storage; the app already stores the QR in
  Postgres (`shop_settings.upi_qr_image`), which works, costs nothing and survives restarts.
  Switching to Storage adds a bucket plus policies and needs the service-role key. My
  recommendation: **keep Postgres**, documented, unless you want Storage for a specific reason.
- **D3 — Account provisioning.** Creating owner/employee logins automatically needs
  `SUPABASE_SERVICE_ROLE_KEY` in the **backend** environment (never in the APK). Without it
  you would create each account by hand in the Supabase dashboard and the developer screen
  would only *link* existing emails. My recommendation: **add the service-role key to Render**
  (server-side only, never shipped to the phone).
- **D4 — Build order.** (i) Roles + multi-tenant + provisioning first, then money features;
  or (ii) **payment window + both WhatsApp templates first**, then roles. My recommendation:
  **(ii)**, because those change the shop's daily work immediately and carry the least risk.

## 8. Phase plan (each phase ends with tests + a report, no phase is "assumed" done)

**Progress:** Phase 3 (payment window) and Phase 4 (WhatsApp templates) shipped in release 1.1.2;
Phase 2 (three roles, provisioning, developer console, audit, monitoring) shipped in release 1.1.3 —
both as OTAs to runtime 1.1.1. Next: Phase 5 (deeper analytics/realtime) and Phase 6 (QA matrix on
two businesses). Roles and credentials are documented in `docs/roles-and-permissions.md`.


| Phase | Content | Verification gate |
| --- | --- | --- |
| 2 | Migrations 0006–0011, permission dependency, `/me` returns role+permissions, employees blocked from aggregates | backend tests incl. cross-shop and role matrix; live DB smoke test |
| 3 | Payment window (CASH/UPI, big QR), `closed_by`, `payment_status`, audit rows | API tests for duplicate/overpay/closed/while-offline; UI walkthrough screenshots |
| 4 | WhatsApp Template A (conditional advance) + Template B (cumulative, combined methods) | golden-text tests for both templates incl. ₹0 advance case |
| 5 | Monthly analytics + owner chart; employee home restricted | SQL correctness vs hand-computed figures |
| 6 | Developer console (per D1) + provisioning + monitoring + audit views | scripted multi-business scenario: 1 dev, 2 owners, 4 employees, 2 businesses |
| 7 | QA matrix from Part 16, APK build, OTA | automated suite green; device checks handed to you with a checklist |

Storage/realtime/monitoring details are in §4; nothing in this plan deletes or rewrites
existing rows, and every migration is additive so the currently installed app keeps working
throughout (the app is already versioned via OTA).

## 9. Honest limitations up front

1. **Real-device testing (Part 16 G) can only be done by you.** I can test API + browser flows;
   I will hand you an exact checklist per phase instead of claiming device verification.
2. **Realtime** adds a Supabase Realtime subscription; on the free plan that is allowed, but a
   15-second polling fallback will be kept so a shop with weak Wi-Fi still updates.
3. **Scope**: this is a multi-session build (roughly 8–12 focused sessions for all phases).
   I will deliver phase by phase, each verified, rather than a half-built everything.
4. **Cost** stays ₹0/month: Supabase free, Render free, Expo free, Vercel free. Play Store
   remains optional ($25 one-time).
