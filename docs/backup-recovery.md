# LaundryDesk — Backup & Recovery

## Ownership
The Supabase project and all business records belong to the shop owner. The developer requires no customer data access for normal operation.

## Backup configuration (to be activated when the Supabase project is provisioned)
1. **Managed backups:** Enable Supabase daily backups (Point-in-Time Recovery on paid tiers, daily backups on free tier) for the owner's project.
2. **Scheduled logical export:** Run a daily `pg_dump` from an owner-controlled machine or scheduled job:
   ```bash
   pg_dump --no-owner --no-privileges --format=custom "$DATABASE_URL" > laundydesk-YYYY-MM-DD.dump
   ```
   Store encrypted backups off-site and retain at least 30 daily + 12 monthly copies.
3. **Data export for the owner:** Phase 5/6 adds `GET /exports/orders` (CSV/JSON) so the owner can export their own records at any time.

## Restoration procedure
1. Stop writes to the app (inform shop staff).
2. Create a fresh Supabase Postgres database or restore into the existing one after verifying a recent backup.
3. Apply migrations if restoring into an empty database (`0001_init.sql`, `0002_rls_and_functions.sql`), then:
   ```bash
   pg_restore --no-owner --no-privileges --dbname="$DATABASE_URL" laundydesk-YYYY-MM-DD.dump
   ```
4. Verify row counts in `shops`, `customers`, `orders`, `order_items`, `payments`, and `shop_token_counters.last_token`.
5. Verify `/health` returns 200, sign in as owner, and confirm a known token is searchable.
6. Resume normal operation.

## Offboarding / account transfer
Transfer the Supabase project and hosted API to the owner's account, export all records, then revoke developer access. Destructive account deletion is deliberately not implemented; it requires an explicit documented confirmation process.
