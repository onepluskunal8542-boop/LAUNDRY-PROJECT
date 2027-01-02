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
