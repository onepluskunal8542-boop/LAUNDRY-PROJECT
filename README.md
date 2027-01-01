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

**Phase 0 — Architecture & Foundation: implemented and locally verified.**
Order lifecycle features (Phases 1–4), live cloud provisioning, hosted deployment, signed release APK, and physical device testing are **not yet delivered** and require owner credentials and phase-by-phase approval.

See `docs/phase0-report.md` for exact test results, build status, and known limitations.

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
