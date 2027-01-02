# LaundryDesk — Deployment Guide

> **Status:** Target architecture documented. Live cloud deployment is **pending owner credentials** (Supabase project, persistent host account, Expo/EAS token).

## Target infrastructure
| Layer | Service | Ownership |
|---|---|---|
| PostgreSQL + Auth + Storage | Supabase (client-owned project) | Client |
| FastAPI API | Persistent Python host (Render / Railway / Fly), HTTPS endpoint | Client |
| Android APK build | Expo EAS cloud build, signed release APK | Client Expo account |

## Backend deployment (Render example)
1. Create a new Web Service from the `backend/` directory, Python 3.11+, start command:
   `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
2. Set environment variables from `backend/.env.example` (`ENVIRONMENT=production`, `SUPABASE_URL`, `DATABASE_URL` using Supabase pooler transaction mode, `ALLOWED_ORIGINS`, `LOG_LEVEL=INFO`, `RATE_LIMIT_PER_MINUTE`).
3. Health check path: `/health`. Verify HTTPS `/health` returns 200 and `/docs` is disabled in production.
4. Keep `SUPABASE_SERVICE_ROLE_KEY` out of runtime API env vars; use it only in offline admin scripts.

## Mobile EAS build
1. `cd mobile && eas login` (or set `EXPO_TOKEN` in CI).
2. Set `EXPO_PUBLIC_*` values via `eas env:create` / app config (public values only).
3. `eas build --platform android --profile production` → signed release APK (`buildType: apk` in `eas.json`, `nodeVersion: 22.20.0`).
4. Backup the Android signing keystore (EAS-managed by default; if custom, store offline securely). Losing it prevents updating the installed APK.

## Security checklist before go-live
- [ ] Owner account exists in Supabase Auth and `shop_members` row maps to the shop
- [ ] Public signup disabled; password reset email configured
- [ ] RLS enabled and verified; runtime DB role cannot see another shop
- [ ] HTTPS enforced on backend; CORS allowlist set; production `/docs` disabled
- [ ] No secrets in Git, `.env`, EAS public env, or APK
- [ ] `/health` monitored; backups configured (see `backup-recovery.md`)

## Keeping the Render free instance awake

Render's free plan sleeps after ~15 minutes idle (30–50 s cold start). The app now tolerates this (60 s timeout, one automatic retry on reads, "server is starting up" message), but for daily shop use either:

1. **Upgrade to Starter ($7/mo)** — recommended before go-live; nothing else changes, and the ping below becomes unnecessary. **Or**
2. **Ping `/health` every 10 minutes** from an external monitor (UptimeRobot, cron-job.org) or GitHub Actions.

GitHub Actions version — copy `docs/snippets/keep-warm.workflow.yml` to `.github/workflows/keep-warm.yml`. Pushing it requires a GitHub token with the `workflow` scope; our current token does not have it, which is why the file ships as a snippet.
