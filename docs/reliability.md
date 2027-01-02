# Reliability & crash-resistance

## The honest answer first

**No app on Earth can be guaranteed to "never crash".** An operating system update, a
memory-starved phone, a corrupt download or a library bug can always take an app down —
anyone who promises otherwise is not telling you the truth.

What *can* be engineered, and is now engineered in LaundryDesk:

1. A crash in the app's own code never shows the customer-facing disaster (white screen or
   "app keeps stopping") — you get a branded recovery screen with **Try again** and
   **Restart app**.
2. Your financial data cannot be lost by a crash, because nothing is stored on the phone:
   orders and payments live in Postgres, and every write is idempotent.
3. A bad update can be undone remotely in ~1 minute, for ₹0, without touching the phone.
4. Every push is tested automatically before an update can be published.

## Layers of defence (all implemented)

| # | Layer | What it does | Where |
| --- | --- | --- | --- |
| 1 | **Route error boundaries** | A render error on any screen shows the recovery screen instead of a white screen; the rest of the app keeps working | `components/AppErrorBoundary.tsx`, exported from `app/_layout.tsx`, `app/(app)/_layout.tsx`, `app/(auth)/_layout.tsx` |
| 2 | **Global JS handler** | Errors that escape every `try/catch` are journalled and swallowed in production (development still shows the red box) | `utils/globalErrorHandler.ts` |
| 3 | **Error journal + Diagnostics** | Last 25 errors kept in memory; Settings → Diagnostics shows version, runtime, update id and lets you share the list on WhatsApp in one tap | `utils/errorLog.ts`, `components/DiagnosticsCard.tsx` |
| 4 | **Defensive data access** | Server data is read through `asArray` / `asNumber` / `asString`, so a missing or malformed field degrades to a placeholder instead of throwing | `utils/safe.ts`, used in Home, Orders, Order details |
| 5 | **Validated input + idempotent writes** | Zod schemas on every form; `Idempotency-Key` on order creation and payments — a double tap or a retried network call can never create a duplicate order or payment | `utils/validation.ts`, `utils/idempotency.ts`, backend `orders` service |
| 6 | **Fail-soft UI states** | Every query has loading, empty and error states with a retry button; nothing fails silently | `components/StateViews.tsx` |
| 7 | **Backend error envelope** | Unhandled server exceptions return a safe JSON error with a request id, never a stack trace | `backend/app/core/errors.py` |
| 8 | **Automatic OTA rollback** | Expo keeps the last working bundle; if a new update fails to load the app falls back to the embedded bundle. Manual rollback: `./scripts/rollback-update.sh --embedded` | `scripts/rollback-update.sh` |
| 9 | **CI before every update** | GitHub Actions runs backend pytest, mobile typecheck, mobile tests and a bundle check on every push — a broken build can never be published | `.github/workflows/ci.yml` |
| 10 | **Nightly data backup** | Every night the shop's tables are exported to a 90-day artifact; run `./scripts/backup-data.sh` manually any time | `.github/workflows/backup.yml`, `scripts/backup-data.sh` |
| 11 | **Server-side truth for money** | Balances are always recomputed by the server from the payment rows; the phone never decides a balance | `backend/app/services/order.py` |

## What is still outside anyone's control

- **Android OS / OEM kills**: a phone with 2% battery, extreme heat or an aggressive
  "battery saver" can stop any app. Reopening it recovers because state lives on the server.
- **No internet**: writes are refused with a clear message instead of being queued. That is
  deliberate — a laundromat must never believe it saved an order that never reached the
  server. Reads show the retry state.
- **Third-party services**: Supabase/Render outages take the app offline temporarily. Your
  data stays intact; the free tier sleeps when idle, so the first request can be slow.
- **A bug nobody has hit yet.** The journal in Diagnostics exists precisely so the first
  occurrence is visible and reportable instead of silent.

## Emergency procedures (each takes under 2 minutes)

1. **Update looks wrong / app misbehaves after an update**
   `EXPO_TOKEN=$(cat ~/.eas-config/expo-token) ./scripts/rollback-update.sh --embedded`
   → the phone returns to the bundle that was built into the APK on the next launch.
2. **A specific update must be undone**
   `./scripts/rollback-update.sh` (lists recent groups) then
   `./scripts/rollback-update.sh <previous-group-id>`.
3. **Something crashed and you were asked what happened**
   Settings → Diagnostics → **Share diagnostics** → send it on WhatsApp.
4. **Data looks wrong**
   `DATABASE_URL='…' ./scripts/backup-data.sh` (or wait for the nightly artifact) and compare
   rows. Payments are append-only; nothing is silently edited or deleted by the app.
5. **Backend down**
   `curl https://laundydesk-api.onrender.com/health` — if it is 200 the API is fine and the
   problem is the phone's network.

## Install-time failures (2027-01-02 incident)

A 94.8 MiB APK failed on the owner's phone: the package installer removed the previous version
and then reported the downloaded file as unreadable. The APK itself was intact (same signing
certificate as the installed app, versionCode 2 > 1 — proven by parsing both APKs), so the
cause was an incomplete/truncated transfer on mobile data.

Mitigations now in place:
- APK reduced to **50.5 MiB** by shipping only phone ABIs (`plugins/with-phone-abis.js`).
- Always verify the byte count before installing (see `docs/release-notes.md` for the exact
  size and SHA-256 of each build).
- Over-the-air updates carry only the JS bundle (a few MB at most), so this download happens
  once per native change, not per release.

## Verification performed

- Deliberate render failure injected into a route, exported and opened in a browser: the
  recovery screen appeared with "Try again" / "Restart app" / technical details
  (screenshot `docs/screenshots/redesign/19-error-boundary.png`), page kept running.
- `utils/safe.ts` and `utils/errorLog.ts` are unit-tested, including the "never return NaN",
  "cap at 25 entries", "listener failure cannot break logging" and "handler installs exactly
  once" cases.
- Mobile suite: **28 tests**; backend suite: **28 tests**; typecheck clean.

## Reminder about scope

These measures make crashes *unlikely*, *recoverable* and *diagnosable* — not impossible.
If you ever need true crash telemetry (symbolicated stack traces from real devices, e.g.
Sentry), it requires a new native build because the SDK is native; it is free at your volume
(Sentry's free tier) and I can add it whenever you want.
