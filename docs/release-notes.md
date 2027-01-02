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

### 1.0.0 UI redesign update (OTA, runtimeVersion 1.0.0, `preview` channel)

**Design**
- Complete visual rebuild on the locked palette (forest `#173F35` / ivory `#F7F5EF` /
  champagne gold `#C6A66B`), Inter typography, 52–58px touch targets and near-flat
  elevation. See `docs/design-system.md`.
- New navigation: Home / Orders / Settings as tabs (nothing else).
- Home: shop name, greeting, large "New order" CTA with next token, search entry, four
  today tiles, recent orders.
- Orders: debounced search by token / name / mobile plus All–Open–Closed filter.
- Order details: 5-digit token hero, balance headline, clothes, payments, WhatsApp.
- Indian currency formatting everywhere (`₹1,25,000`).
- Brand assets regenerated in the locked palette (launcher icon and splash take effect at
  the next native build; the in-app mark updates immediately).

**New**
- **Your own UPI QR image** — Settings → "Your own UPI QR" lets the owner upload the QR
  their bank / GPay / PhonePe / Paytm already gives them (PNG or JPEG ≤700 KB). Orders then
  show that image; the amount is displayed beside it. "Remove uploaded QR" goes back to a
  generated code. Needs the new build because the photo picker is native.
- **UPI QR on the order screen** — `GET /orders/{id}/upi-qr` returns a forest QR for the
  exact outstanding balance; `GET /orders/{id}/upi-link` powers "Open UPI app".
- **Quick-fill amounts** — Full / ₹100 / ₹200 / ₹500 chips on the payment form.
- **Payment notes** — optional 1–200 character note stored per payment
  (migration `0004_payment_notes.sql`).
- Close-order confirmation dialog; sign-out confirmation.

**Unchanged contracts**
- Token allocation, balance calculation, idempotency, closure rules, auth and shop
  scoping are untouched; the redesign is presentation plus the additive UPI/notes fields.

### 1.1.0 APK (final native build, 2027-01-02)

Why a new APK was required: the owner asked for "upload your own UPI QR image", which needs
the Android photo picker (`expo-image-picker`) — a native module that cannot be delivered by
an over-the-air JavaScript update.

| Field | Value |
| --- | --- |
| File | `release/laundydesk-1.1.0.apk` |
| Size / SHA-256 | 99,409,261 bytes · `f3acf60cb138557eb96c2cbba33c3c08ecb03ab2bebcdbbcd9f28306faa6d1d7` |
| Version / versionCode | 1.1.0 / 2 (runtimeVersion 1.1.0, policy `appVersion`) |
| Package | `com.laundydesk.app` (same package → installs over 1.0.0, no uninstall needed) |
| Signing | EAS remote keystore `Build Credentials XSm9qJev-3` — same keystore as 1.0.0 |
| EAS build | `8d89985d-448f-46da-a8a4-80aae86f6001` (profile `preview`, ~16 min) |
| Native check | `expo-image-picker` and `ExpoFontLoader` present in `classes.dex` |

Also included in this build: forest-green launcher icon and splash (the previous artwork was
navy), Inter fonts, the full redesign, UPI QR + quick-fill + payment notes, and the QR upload
screen.

Versioning change: `eas.json` now uses `appVersionSource: "local"`, so the version lives in
`app.json` (`1.1.0`, `versionCode 2`) instead of on EAS's servers. Future JS-only changes keep
going out as free OTA updates against runtimeVersion 1.1.0.

### Previous OTA, still valid for the 1.0.0 install

Update group `fd134011-21f7-4dc9-9b27-31e5e318a1e1` (branch `preview`, runtimeVersion 1.0.0,
Android) carries the redesign to the already-installed 1.0.0 app. It includes the QR-upload UI,
which detects the missing native picker and asks the owner to install the 1.1.0 build instead
of crashing.

### Reliability update (OTA, 2027-01-02)

- Route-level error boundaries on the root, app and auth layouts: a render error shows a
  branded recovery screen instead of a white screen or "app keeps stopping".
- Global JavaScript error handler journals uncaught errors in production (red box retained in
  development) and never rethrows.
- `utils/safe.ts` guards every screen against missing/malformed API fields (`asArray`,
  `asNumber`, `asString`, `safeCall`, `clampMoney`).
- Settings → **Diagnostics**: app version, runtime, update id, errors this session, one-tap
  "Share diagnostics" over WhatsApp.
- CI workflow (tests + typecheck + bundle check on every push), nightly data backup workflow,
  `scripts/backup-data.sh`, `scripts/rollback-update.sh` (instant rollback to the embedded
  bundle or to a previous update group).
- Published to runtime 1.1.0 (`bd1aee16…`) and runtime 1.0.0 (`c3ac88bb…`).

### 1.1.1 APK — half the size (2027-01-02)

The 1.1.0 APK (94.8 MiB) failed to install on the owner's phone after the download was
interrupted; Android removed the old version and then rejected the incomplete file. Shipping a
much smaller APK removes that failure mode.

| Field | Value |
| --- | --- |
| File | `release/laundydesk-1.1.1.apk` |
| Size / SHA-256 | 52,914,431 bytes (50.5 MiB) · `1c209dee63ff502a3eb732b698f5b18b1f318d09eb18679863b32cd1e080ad74` |
| Version | 1.1.1, versionCode 3, runtimeVersion 1.1.1 |
| Package / signing cert | `com.laundydesk.app` · SHA-256 `85 37 E4 E4 DB 53 FB D3 D0 2B 9C 47 11 9C 5B CC 23 6A F4 C0 84 2D 3F 5D 1C 23 DD 30 89 97 0A 81` (identical to 1.0.0 and 1.1.0 — updates install in place) |
| ABIs | `arm64-v8a`, `armeabi-v7a` only (emulator x86/x86_64 natives removed: −44 MiB) |
| Implementation | `mobile/plugins/with-phone-abis.js` (config plugin writing `reactNativeArchitectures`) |
| EAS build | `8dbffae8-21ad-4b62-a1f7-63a4519d6e68` |
| Verified | package, version, minSdk 24, signature, both ABIs, `expo-image-picker` and `ExpoFontLoader` present in `classes.dex` |

Anything older than 1.1.1 (including 1.0.0) remains installable, and 1.1.1 supersedes them
(higher versionCode). Future OTA updates target runtimeVersion 1.1.1.

## 1.1.2 — Payment window and WhatsApp templates (2027-01-02, OTA)

Runtime 1.1.1 · delivered as an over-the-air update to the installed APK (no rebuild, no download).

**New — payment window (Part 6 of the SaaS brief)**
- Dedicated *Collect payment* screen reached from the order: token, customer, total, previously
  received and a large **outstanding** figure, then exactly two choices — **CASH** and **UPI**.
- CASH: amount pre-filled with the balance, quick-fill chips, then **CONFIRM CASH RECEIVED**.
- UPI: the shop's QR rendered at 288 px, square, never cropped or stretched, with white padding,
  the exact amount underneath, "SCAN THE QR CODE TO COMPLETE YOUR PAYMENT" and
  **VERIFY PAYMENT RECEIVED** behind a confirmation dialog.
- Missing QR shows "UPI QR code has not been configured. Please contact the shop owner."
- Selecting a method or showing the QR never marks anything paid: the balance moves only after
  the server confirms the payment row. Repeated taps reuse one idempotency key.
- When the balance reaches ₹0 the same screen offers **Close order & mark as delivered** and then
  **Share delivery confirmation on WhatsApp**.

**New — WhatsApp templates (Parts 11 and 12)**
- Template A (new-order receipt) is now rendered server-side with the exact copy: token #, order
  date, item lines, total, conditional **Advance Received** (removed entirely at ₹0), balance due,
  collection date (or the "contact our store" line when no date exists), business name and contact.
- Template B (delivery + payment confirmation) is new: cumulative amount actually received,
  combined payment method, status PAID, and no mention of advance, balance or anything pending.
- Both use `wa.me` click-to-chat; the API never claims a message was delivered.
- New setting: **Shop phone / address** — the last line of every WhatsApp message.

**Data (additive migration `0006_money_and_templates.sql`, already applied)**
- `payments.payment_status`, `payments.confirmed_by`, `payments.transaction_reference`
  (back-filled `confirmed_by = recorded_by` for the 9 existing payments).
- `orders.closed_by`, `shops.business_contact`, plus two indexes.

**Verified**
- Backend 37 tests (9 new template tests), live API checked against the production database:
  Template A with and without an advance, Template B on a closed order, `409 ORDER_NOT_CLOSED`
  on an open one.
- Full UI run: cash ₹200 → UPI ₹400 → ₹0 outstanding → closed → delivery confirmation shows
  `CASH + UPI` and ₹600. Screenshots 21–26 in `docs/screenshots/redesign/`.

## 1.1.3 — Three access levels, provisioning and the developer console (2027-01-02, OTA)

Runtime 1.1.1 · over-the-air update.

**Roles (Parts 1–3 of the SaaS brief)**
- **Developer** (`platform_admins`) — own console: every business with today/month/all-time
  collections, account management with provisioning and suspension, monitoring (errors, auth
  failures, payment failures), and the audit trail.
- **Owner** — everything as before, plus a *Collections* card (this month, last month, open /
  closed, monthly history bars) built from confirmed payments in the business timezone.
- **Employee** — new home with no money aggregates: new order, token search, open orders,
  recent orders. Shop settings, the UPI QR image and collection totals are refused by the API.

**Enforcement (server-side, on every request)**
- `GET /me` now returns `{role, permissions, shop, settings, display_name}` and is the only
  source the app uses to decide which screens to show — nothing is stored on the device.
- `require_permission()` / `require_owner()` / `require_platform_admin()` dependencies.
- RLS second layer: `laundydesk_current_shop_id()` requires an active membership in an active
  business; `platform_admins`, `platform_audit_logs` and `error_events` have no client policies.
- Suspended account → `403 ACCOUNT_SUSPENDED`; suspended business → `403 BUSINESS_SUSPENDED`.

**Accounts**
- `POST /dev/businesses` creates a business, its settings, its token counter and its owner login.
- `POST /dev/accounts` provisions owner/employee/developer logins; `PATCH /dev/accounts/{id}`
  suspends, reactivates, renames or changes permissions. Two provisioning paths (Supabase Admin
  API, or GoTrue-compatible direct provisioning when no service-role key is present) — both tested.
- Public registration remains disabled.

**Data (migration `0007_role_model.sql`, applied)**
- `shop_members.status|display_name|permissions`, `shops.status|created_by`
- new: `platform_admins`, `activity_logs`, `platform_audit_logs`, `error_events`
- functions `laundydesk_membership()`, hardened `laundydesk_current_shop_id()` (SECURITY DEFINER)
- legacy `role = 'owner'` constraint replaced by `('owner','employee')`

**Screens added**: developer home, accounts, monitoring/audit, business detail; owner
collections card; employee home. Screenshots 27–33.
