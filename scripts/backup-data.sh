#!/usr/bin/env bash
# Nightly-friendly data backup: exports orders, payments, customers and settings to CSV.
# Runs against the Supabase Postgres connection string; costs ₹0.
#
# Usage:  DATABASE_URL='postgresql://…' ./scripts/backup-data.sh [output-dir]
set -euo pipefail

OUT_DIR="${1:-backups/$(date -u +%Y%m%dT%H%M%SZ)}"
: "${DATABASE_URL:?Set DATABASE_URL (Supabase connection string)}"
mkdir -p "$OUT_DIR"

TABLES=(orders payments customers order_items shop_settings shops)

for table in "${TABLES[@]}"; do
  echo "→ exporting $table"
  psql "$DATABASE_URL" --set=sslmode=require --csv -c "SELECT * FROM $table" > "$OUT_DIR/$table.csv"
done

echo "✔ backup written to $OUT_DIR"
ls -lh "$OUT_DIR"
