# LaundryDesk

**Every Order. One Token. Zero Confusion.**

Professional Android application for laundry and dry-cleaning businesses, replacing the handwritten order slipbook with a token-based workflow.

- **Mobile:** React Native / Expo / TypeScript / Expo Router
- **Backend:** Python / FastAPI / Pydantic / SQLAlchemy
- **Database:** Supabase PostgreSQL with RLS, migrations, atomic token allocation
- **Auth:** Supabase Auth (owner-only; no public registration)

## Repository structure

```
LaundryDesk/
  mobile/       Expo Android application
  backend/      FastAPI service
  database/     SQL migrations, schema.sql, seed.sql, migration validator
  docs/         Architecture, API, setup, deployment, backup, user guide, test report, release notes
  package.json  Dev-only SQL validation tooling
```

## Status

**v1.0.0 — full order workflow delivered and verified against live cloud infrastructure.**

- Live backend: `https://laundydesk-api.onrender.com` (Supabase Postgres + Auth, eu-west-1)
- Signed APK: `release/laundydesk-1.0.0.apk` (package `com.laundydesk.app`, v2-signed)
- Over-the-air updates wired (`expo-updates`, channel `preview`)
- Order creation with atomic 5-digit tokens, search, WhatsApp receipts, payments, closure, dashboard, settings
- Tests: 15 backend unit + 41 live integration + 7 mobile unit, plus a verified UI walkthrough

Outstanding before daily shop use: owner device verification, Render Starter upgrade (no cold starts), optional Play Store publication.
See `docs/phase1-4-report.md` and `docs/test-report.md`.

## Quick start (development)

1. Copy `backend/.env.example` to `backend/.env` and fill Supabase/DB values.
2. `cd backend && pip install -r requirements.txt && uvicorn app.main:app --reload`
3. Apply `database/migrations/*.sql` then `database/seed.sql` to Supabase Postgres.
4. Create `mobile/.env` with `EXPO_PUBLIC_API_BASE_URL`, `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`.
5. `cd mobile && npm install && npx expo start --dev-client` (Node >= 22.13).

## Documentation

- [Architecture](docs/architecture.md)
- [API](docs/api.md)
- [Setup](docs/setup.md)
- [Deployment](docs/deployment.md)
- [Backup & Recovery](docs/backup-recovery.md)
- [Owner User Guide](docs/user-guide.md)
- [Test Report](docs/test-report.md)
- [Release Notes](docs/release-notes.md)
- [Phase 0 Report](docs/phase0-report.md)
