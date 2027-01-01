# LaundryDesk — Local Development Setup

## Prerequisites
- Node.js >= 22.13 (Expo SDK 58 Metro requirement), npm
- Python 3.11+
- A Supabase project owned by the client (URL, anon key, Postgres connection string)
- For EAS builds: Expo account with `EXPO_TOKEN` and Android build credentials

## 1. Database
Migrations are applied in order, then seed:
```bash
psql "$DATABASE_URL" -f database/migrations/0001_init.sql
psql "$DATABASE_URL" -f database/migrations/0002_rls_and_functions.sql
psql "$DATABASE_URL" -f database/seed.sql
```
`database/schema.sql` is the generated authoritative snapshot. `npm run validate:sql` at the repo root validates migrations and RLS/token allocation against real PostgreSQL compiled to WASM (dev-only check).

Provision the owner in Supabase Auth (Dashboard → Authentication → Users → Add user), then link them:
```sql
INSERT INTO shop_members (shop_id, user_id, role)
SELECT id, '<OWNER_AUTH_UUID>'::uuid, 'owner' FROM shops WHERE slug = 'shivaay-laundry';
```

## 2. Backend
```bash
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env   # fill SUPABASE_URL, DATABASE_URL, etc.
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
python3 -m pytest -q
```
`/health` must return 200 with `database: ok`. Open `/docs` for the live OpenAPI schema.

## 3. Mobile
Create `mobile/.env` (never commit):
```
EXPO_PUBLIC_API_BASE_URL=https://your-backend.example
EXPO_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=your-publishable-anon-key
```
```bash
cd mobile
npm install
npm run typecheck
npm test
npx expo start --dev-client
```
Build checks:
```bash
npx expo export --platform android --output-dir /tmp/laundydesk-export
eas build --platform android --profile preview
```

## Environment variables
See `backend/.env.example` and `docs/deployment.md`. Never place `SUPABASE_SERVICE_ROLE_KEY` or a signing keystore in the APK or Git.
