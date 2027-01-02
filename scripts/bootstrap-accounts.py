#!/usr/bin/env python3
"""Bootstrap the platform developer account and demo staff accounts.

Run once per environment from the backend virtualenv:

    cd backend && python ../scripts/bootstrap-accounts.py

What it does (idempotent — safe to re-run):

1. Makes sure a `platform_admins` row exists for the developer login.
2. Creates the developer login through the same provisioning path the console uses
   (Supabase Admin API when `SUPABASE_SERVICE_ROLE_KEY` is set, otherwise direct
   GoTrue-compatible provisioning).
3. Optionally creates employee logins for the demo shop and links them as members.

Passwords come from arguments or environment variables so no credential is stored in Git:

    DEV_EMAIL=dev@example.com DEV_PASSWORD='…' python ../scripts/bootstrap-accounts.py
"""
from __future__ import annotations

import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "backend"))

from sqlalchemy import text  # noqa: E402

from app.core.db import get_engine  # noqa: E402
from app.services.accounts import _create_via_sql, _admin_api_configured  # noqa: E402
from app.services.accounts import _create_via_admin_api  # noqa: E402
from sqlalchemy.orm import Session  # noqa: E402

DEV_EMAIL = os.environ.get("DEV_EMAIL", "dev@laundydesk.app").strip().lower()
DEV_PASSWORD = os.environ.get("DEV_PASSWORD", "")
DEV_NAME = os.environ.get("DEV_NAME", "Platform Developer")


def main() -> int:
    if not DEV_PASSWORD:
        print("DEV_PASSWORD is required (never commit credentials to Git).", file=sys.stderr)
        return 2
    engine = get_engine()
    if engine is None:
        print("DATABASE_URL is not configured.", file=sys.stderr)
        return 2

    with Session(bind=engine) as db:
        existing = db.execute(
            text(
                "SELECT pa.user_id FROM platform_admins pa "
                "JOIN auth.users u ON u.id = pa.user_id WHERE lower(u.email) = :email"
            ),
            {"email": DEV_EMAIL},
        ).scalar_one_or_none()

        if existing is None:
            print(f"creating developer login {DEV_EMAIL} via "
                  f"{'admin API' if _admin_api_configured() else 'direct provisioning'}")
            try:
                user_id = (
                    _create_via_admin_api(DEV_EMAIL, DEV_PASSWORD, DEV_NAME)
                    if _admin_api_configured()
                    else _create_via_sql(db, DEV_EMAIL, DEV_PASSWORD, DEV_NAME)
                )
            except Exception as exc:  # already created by hand in Supabase dashboard
                print(f"login creation failed ({exc}); trying to link an existing auth user")
                user_id = db.execute(
                    text("SELECT id FROM auth.users WHERE lower(email) = :email"), {"email": DEV_EMAIL}
                ).scalar_one_or_none()
                if user_id is None:
                    raise
            db.execute(
                text(
                    "INSERT INTO platform_admins (user_id, display_name, note) "
                    "VALUES (:uid, :name, 'bootstrapped') ON CONFLICT (user_id) DO NOTHING"
                ),
                {"uid": str(user_id), "name": DEV_NAME},
            )
            db.commit()
            print(f"developer ready: {DEV_EMAIL} -> {user_id}")
        else:
            print(f"developer already present: {DEV_EMAIL} -> {existing}")

        shops = db.execute(text("SELECT id, name FROM shops ORDER BY created_at")).mappings().all()
        print("businesses:", ", ".join(f"{s['name']} ({s['id']})" for s in shops) or "none")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
