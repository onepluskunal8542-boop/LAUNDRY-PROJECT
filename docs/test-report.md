# LaundryDesk — Test Report

Environment: real Supabase PostgreSQL (`puslltboyumyanyhfjsz`, eu-west-1) + deployed FastAPI
(`https://laundydesk-api.onrender.com`). No mocked database anywhere in these results.

## 1. Database migrations
Command: `npm run validate:sql` → **PASS**
- `0001_init.sql`, `0002_rls_and_functions.sql`, `0003_order_idempotency.sql`, `seed.sql`
- RLS enabled on all 8 tables; cross-shop isolation verified; `allocate_order_token` rejects a foreign shop
- Sequential allocation verified (tokens 1, 2)

## 2. Backend unit tests
Command: `cd backend && python3 -m pytest -q` → **15 passed**
Health, DB-down path, auth enforcement, unlinked-account 403, rate limiting, PyJWT HS256 verification (valid/expired/aud/iss/tampered), HTTPS config guard.

## 3. Integration suite (live API + live Postgres)
Command: `cd backend && python3 tests/integration_phase1_4.py` → **41 passed, 0 failed**
Covers:
- token preview never allocates
- order creation, balance = total − advance, advance stored as payment
- duplicate submit with same Idempotency-Key replays the same order (no second token)
- sequential tokens across separate orders
- **8 parallel creates → unique, gap-free, sequential tokens, zero failures**
- search by token / name / phone, status filter, invalid status rejected
- receipt text contains the token; `wa.me` URL uses the full international number; text is URL-encoded
- receipt-sent persisted only after owner confirmation
- partial payment, idempotent payment replay (no double charge), overpay rejected, zero rejected, missing key rejected
- close blocked while balance outstanding; close succeeds at zero; duplicate close idempotent; payment on closed order rejected
- closed order retains items and full payment history (3 payments)
- dashboard aggregates; settings update; empty settings patch rejected
- auth required on list/create; unknown order → 404

## 4. Concurrency (explicit run)
10 simultaneous `POST /orders` against production Postgres → tokens `3…12`, **unique and sequential, 0 failures**.

## 5. Mobile
- `npm run typecheck` (TypeScript 6, strict) → **PASS**
- `npm test` → **7 passed** (INR parsing/formatting, token formatting, error messages, form validation)
- `npx expo install --check` → dependencies up to date
- `npx expo export --platform android` → bundles successfully

## 6. End-to-end UI walkthrough (headless browser against the real API)
| Step | Result |
|---|---|
| Owner login | ✅ lands on dashboard |
| Dashboard | ✅ open orders 0, outstanding ₹0, collected ₹0, "Next token 00001" |
| New order | ✅ preview shows 00001 before submit; chips add items with quantity steppers; balance preview ₹950 |
| Create order | ✅ navigates to Order created, **TOKEN 00001**, ₹1,250 total, ₹300 UPI advance, ₹950 balance |
| Partial payment ₹500 | ✅ balance updates to ₹450, payment appears in history |
| Settle ₹450 | ✅ balance ₹0, status shows "PAID · READY TO CLOSE" |
| Close order | ✅ status CLOSED, closed timestamp shown, history retained |
| Search "00001" | ✅ 1 result, Ravi Kumar |
| Settings screen | ✅ loads real shop name, receipt header/footer, UPI field |

## 7. Not performed
- Physical Android device install/testing (**pending owner**)
- Load testing beyond 10 concurrent writes
- Play Store submission/review

---

# Test report — v1.1 redesign + UPI QR (2027-01-02)

Scope: full UI/UX redesign per the official design direction, plus feature set A
(UPI QR on the order screen, quick-fill amounts, payment notes).

## 1. Automated

| Suite | Command | Result |
| --- | --- | --- |
| Backend unit | `python3 -m pytest` (backend/) | **24 passed** (was 15; +4 UPI payload/QR tests, +5 UPI route contract tests) |
| Mobile unit | `npm test` (mobile/) | **19 passed** (was 14; +4 Indian-grouping/currency/date tests, +5 contract tests) |
| TypeScript | `npx tsc --noEmit` | **clean** |
| Web bundle | `npx expo export --platform web` | **success** (all routes bundled) |

New backend tests:
- `tests/test_upi_qr.py` — payload contains `pa/pn/am/cu/tn`, amount omitted at ₹0,
  characters escaped (`a+b@upi`, `Ram & Sons?`), PNG signature + size.
- `tests/test_upi_routes.py` — `/upi-link` and `/upi-qr` require auth (401), unknown order
  → 404 `ORDER_NOT_FOUND`, shop without a UPI ID → 409 `UPI_NOT_CONFIGURED`.

New mobile tests:
- `__tests__/format.test.ts` — `groupIndianDigits` (1,250 / 12,500 / 1,25,000 / 12,34,56,789),
  `formatINR` lakh output, forced/suppressed paise, `formatShortDate`.
- `__tests__/base64.test.ts` — byte→base64 encoder used for the in-app QR data URI.
- `__tests__/contracts.test.ts` — API client still calls `/upi-qr` + `/upi-link` and sends
  `note`; order screen keeps quick-fill chips, the note field, the confirmation dialog and
  the "close only at ₹0" guard; navigation is exactly Home/Orders/Settings; theme keeps the
  locked palette, Inter faces and the 52px touch floor; amounts go through `formatINR`.

## 2. Deployment verified

- `GET /health` → 200 on `https://laundydesk-api.onrender.com`.
- `GET /orders/{id}/upi-link` and `/upi-qr` → **401 without a token** (routes live in
  production after the Render redeploy; before the redeploy they returned 404).
- Migration `0004_payment_notes.sql` applied to the live database (`payments.note`,
  `CHECK (1..200 chars)`).

## 3. End-to-end walkthrough (headless Chromium, 412×900, against the live API)

Screenshots: `docs/screenshots/redesign/01…15`.

| # | Step | Result |
| --- | --- | --- |
| 1 | Login screen | ✅ new brand card, Inter, 58px Sign in |
| 2 | Submit empty | ✅ inline field errors, no request sent |
| 3 | Sign in | ✅ Home: shop name, greeting, next token, today tiles, recent orders |
| 4 | Orders tab | ✅ list with token/name/amount/date and OPEN/PAID/CLOSED pills |
| 5 | Search "0000" | ✅ filtered results, count line |
| 6 | Search "zzzz-no-match" | ✅ "No matching orders" empty state |
| 7 | Settings | ✅ real shop name, UPI ID `shop@upi`, receipt header/footer |
| 8 | New order (empty) | ✅ next-token preview 00003 |
| 9 | New order (filled) | ✅ 2×Shirt + 1×Bed Sheet, ₹1,250 total, ₹500 advance, balance card |
| 10 | Create order | ✅ **real write** → token 00003, balance ₹750, **UPI QR rendered for ₹750** |
| 11 | Record ₹200 by UPI + note | ✅ form filled from the ₹200 quick-fill chip |
| 12 | Payment recorded | ✅ success banner, balance ₹550, QR re-rendered for ₹550, note shown in history |
| 13 | Settle ₹550 (Full chip) | ✅ balance ₹0, status "PAID · READY TO CLOSE" |
| 14 | Close order | ✅ confirmation dialog "Closing is final…" |
| 15 | Confirm close | ✅ status CLOSED, ₹0 settled, QR and payment form hidden, history kept |

Database after the walkthrough (production Supabase):

```
token 1  CLOSED  ₹350  paid ₹350  (2 payments)
token 2  OPEN    ₹663  paid ₹663  (1 payment)
token 3  CLOSED  ₹1,250 paid ₹1,250 (3 payments)

payments.note sample: 200.00 | UPI | "Advance by UPI, ref 4471"
```

Zero browser console errors or page errors across the whole walkthrough.

Verification data to clean up before launch: orders 00001–00003 are verification rows
(00003 is named "Verification Order"); they can stay closed or be removed when the
owner resets the shop for real use.

## 4. Owner-uploaded UPI QR (added on request)

- Migration `0005_uploaded_upi_qr.sql` applied to the live database (`upi_qr_image bytea`,
  `upi_qr_image_mime`, `upi_qr_image_updated_at`, size check ≤256 KB).
- Verified against the live API: upload → `has_upi_qr_image: true`; `GET /orders/{id}/upi-qr`
  returned the uploaded PNG (`X-QR-Source: uploaded`); `DELETE` → 204 and the endpoint went
  back to a generated QR (`X-QR-Source: generated`); a non-image upload was rejected with
  `400 INVALID_IMAGE`.
- The uploaded image round-trips intact: OpenCV decodes it to the original intent
  (`upi://pay?pa=shivaaylaundry%40okhdfcbank&pn=SHIVAAY%20LAUNDRY&cu=INR`).
- UI verified in the browser (screenshots 16–18): empty state, upload, saved banner,
  preview thumbnail, and the order screen showing the uploaded QR with
  "Your own QR · scan with any UPI app".
- Backend suite now **28 passed**, mobile **20 passed**, typecheck clean.

## 5. Not performed

- **Physical Android device testing of this redesign** — the update must be opened by the
  owner on the installed app to confirm the new UI on hardware.
- **QR upload on a real phone**: the photo picker is a native module that is not inside the
  installed 1.0.0 APK, so it needs the new build (JS keeps working; the button explains it).
- Splash screen and launcher icon show the new forest-green artwork only after that build.
- Play Store submission.

## 5. QR payload decoded from the shipped UI

The QR in `docs/screenshots/redesign/10-order-detail-upi-qr.png` (rendered by the app,
not by a test harness) decodes with OpenCV to:

```
upi://pay?pa=shop%40upi&pn=Shivaay%20Laundry%20%26%20Dry%20Cleaners&am=750.00&cu=INR&tn=Token%2000003
```

i.e. the live shop name, the exact outstanding balance (₹750), INR and the token number —
so any UPI app scans a correct, payable intent.

## 6. Release artefacts

| Artefact | Status |
| --- | --- |
| OTA `fd134011-21f7-4dc9-9b27-31e5e318a1e1` (runtime 1.0.0, android) | published, verified via `eas update:list` |
| APK 1.1.0 (`release/laundydesk-1.1.0.apk`) | built by EAS (`8d89985d-…`), versionCode 2, signed with the same keystore, image picker + fonts present in `classes.dex` |

## 7. Reliability hardening (2027-01-02)

| Check | Result |
| --- | --- |
| Deliberate render failure injected into a route | branded recovery screen shown ("Try again" / "Restart app" / technical details), app kept running — screenshot `19-error-boundary.png` |
| Settings → Diagnostics | shows app version 1.1.0, runtime, update id, error count and "Share diagnostics" — screenshot `20-settings-diagnostics.png` |
| `utils/safe.ts` unit tests | total functions: `asArray` on 6 bad shapes, `asNumber` never NaN, `asString`/`asBoolean`, `safeCall` swallowing, `clampMoney` |
| `utils/errorLog.ts` unit tests | 25-entry cap, newest first, listener notification, listener failure isolation, share text |
| `utils/globalErrorHandler` unit test | installs exactly once, journals uncaught errors, no-op when `ErrorUtils` is absent |
| Mobile suite | **28 passed** (was 20) |
| Backend suite | **28 passed** |
| Typecheck / web export | clean |
| OTA published | runtime 1.1.0 → `bd1aee16-b7e0-4fae-a4dc-df856b9ca15a`; runtime 1.0.0 (older install) → `c3ac88bb-804d-48a1-86f7-cb734346f5c5` |

CI (`.github/workflows/ci.yml`) runs backend pytest + mobile typecheck + mobile tests + an
Android bundle check on every push. Nightly backup (`.github/workflows/backup.yml`) exports
orders/payments/customers/settings to a 90-day artifact once `DATABASE_URL` is added as a
repository secret.

## 8. Android bundle

`npx expo export --platform android` → success (`entry-*.hbc`, 4.8 MB), so the OTA bundle
for runtimeVersion 1.0.0 builds cleanly. The custom Inter fonts need `expo-font`, which is
already inside the installed APK (verified: `ExpoFontLoader` / `ExpoFontUtils` present in
the packaged `classes.dex`), so loading them does not require a new APK.


## 9. Payment window + WhatsApp templates (2027-01-02)

Environment: local API (`uvicorn`) pointed at the **production** Supabase database, web build of
the same commit, Chromium at 412×900. No mocked database.

### Automated
- `pytest` — **37 passed** (9 new in `tests/test_whatsapp_templates.py`): Indian money grouping,
  timezone-aware dates, Template A with advance ₹300, Template A with advance ₹0 (the word
  "Advance" and any "₹0" must be absent, no triple newline), Template A with no collection date
  (fallback sentence, no invented date), Template B cumulative ₹800 with `CASH + UPI`, Template B
  single method, contact line removed when unset, unknown template rejected.
- `npm test` — **29 passed** (contract tests updated: payment window copy, idempotency ref,
  template query parameter, reference field reaching the API).
- `tsc --noEmit` — clean.

### Live API checks (production data)
| Check | Result |
| --- | --- |
| `GET /orders/{id}/receipt` (open order, no advance) | Template A, no Advance line, balance ₹600, collection 04 Jan 2027 |
| `GET /orders/{id}/receipt?template=delivery` (closed) | Template B, ₹680 received, method `CASH` |
| `GET /orders/{id}/receipt?template=delivery` (open) | `409 ORDER_NOT_CLOSED` |
| `POST /orders/{id}/payments` twice with one key | one payment row (idempotent), verified in SQL |

### UI walkthrough (order 00008, real row)
1. Order → **Collect ₹600** → payment window, outstanding ₹600 in warning colour.
2. CASH → amount 200 → **CONFIRM CASH RECEIVED** → banner, "Previously received ₹200", outstanding ₹400.
3. UPI → QR rendered 288 px square (owner's uploaded Slice QR, uncropped) → **VERIFY PAYMENT
   RECEIVED** → confirmation dialog → confirm → outstanding ₹0, box turns green.
4. **Close order & mark as delivered** → banner → closed card with a single **Share delivery
   confirmation on WhatsApp** button.
5. SQL: `orders.closed_by` set, both payments `payment_status = PAID` with `confirmed_by` set.
6. Template B for that order now reads "payment of ₹600 … Payment Method: CASH + UPI".

### Not tested here
- Actual WhatsApp delivery (opens the WhatsApp app on a phone; nothing is sent by the API).
- Behaviour on the physical device — handed to the owner as the install/verify checklist.

## 10. Roles, provisioning and multi-tenant isolation (2027-01-02)

Environment: production Supabase database, local API for the new code, web build of the same
commit, Chromium at 412×900. Accounts created through the real provisioning paths.

### Automated
- `pytest` — **51 passed** (14 new in `tests/test_roles.py`): employee refused on analytics,
  settings and the QR image; UPI verification refused without the permission; closure refused
  without the permission; shop accounts refused on all four `/dev` routes; suspended membership
  and suspended business refused with distinct codes; developer identity has no shop and no
  shop rights; role/permission maps cannot be widened.
- `npm test` — **32 passed** (3 new contract tests: role branches in Home/Settings/Pay, developer
  routes registered, session hook never reads a role from storage).
- `tsc --noEmit` — clean.

### Live API checks
| Check | Result |
| --- | --- |
| `GET /me` as developer | `{role: "developer", shop: null, permissions: {}}` |
| `GET /dev/overview` | 1 business, ₹5,293 collected today, 3 accounts, error count |
| `POST /dev/accounts` (Admin API path) | staff1 created, `provisioning: admin_api`, signs in |
| `POST /dev/accounts` (direct path, no service key) | staff2 created, `provisioning: direct`, signs in |
| `GET /dev/accounts` | owner, 2 employees, 1 developer |
| `PATCH /dev/accounts/{id}` suspend | `/me` → `403 ACCOUNT_SUSPENDED`; restored |
| `PATCH /dev/businesses/{id}/status` suspend | owner `/me` → `403 BUSINESS_SUSPENDED`; restored |
| `PATCH /dev/accounts/{id}` revoke `payment.verify_upi` | UPI payment → `403 PERMISSION_DENIED`, cash unaffected |
| `GET /dev/audit` | account.create / account.update / business.status / business.inspect rows |

### UI walkthrough
1. Developer signs in → platform home: 1 business, 3 accounts, error count, business card with
   today/month/orders/staff; Accounts screen lists every login with suspend buttons; Monitoring
   shows failure counters, recent failures and the audit trail; business detail shows money,
   members and recent orders with the suspend switch.
2. Owner signs in → unchanged home **plus** the Collections card (this month ₹5,293, last month
   ₹0, outstanding ₹66,906, open/closed 5/6, monthly bar).
3. Employee signs in → home shows only New order, token search, open orders and recent orders.
   Body text contains no "Collected today"; Settings contains no "Save settings"; the UPI button
   is disabled with the explanation when the permission is revoked.

### Not tested here
- Physical-device behaviour for each role (the owner can now sign in as staff to check).
- Deleting accounts (out of scope on purpose: accounts are suspended, never deleted, so the
  order history they created stays attributable).
