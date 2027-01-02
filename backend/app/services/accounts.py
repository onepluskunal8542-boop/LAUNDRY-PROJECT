"""Account provisioning and administration (developer-only surface).

Two paths exist for creating a login, in this order:

1. **Supabase Admin API** — used when `SUPABASE_SERVICE_ROLE_KEY` is configured on the
   backend. This is the supported path and the one to prefer in production.
2. **Direct provisioning** — used when no service-role key is available. It writes the same
   rows GoTrue would (bcrypt password via pgcrypto + matching `auth.identities` row) so the
   account can sign in with email + password immediately.

Either way the credentials never touch the APK, the service-role key never leaves the
backend environment, and the response never contains a password hash.

Public registration stays disabled: accounts are created here, by a developer, or not at all.
"""
from __future__ import annotations

import re
from typing import Any
from uuid import UUID

import httpx
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..core.config import get_settings
from ..core.db import clear_rls_context
from ..core.errors import ApiError
from ..core.logging import get_logger
from ..core.security import TokenVerifier  # noqa: F401  (kept for symmetry with other modules)
from .activity import log_platform_action

logger = get_logger(__name__)

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s.]+\.[^@\s]+$")
ROLES = ("developer", "owner", "employee")


def _normalise_email(email: str) -> str:
    email = (email or "").strip().lower()
    if not EMAIL_RE.match(email):
        raise ApiError(422, "INVALID_EMAIL", "Enter a valid email address.")
    return email


def _admin_api_configured() -> bool:
    settings = get_settings()
    return bool(settings.supabase_url and getattr(settings, "supabase_service_role_key", ""))


def _create_via_admin_api(email: str, password: str, display_name: str | None) -> UUID:
    settings = get_settings()
    url = f"{settings.supabase_url.rstrip('/')}/auth/v1/admin/users"
    payload = {
        "email": email,
        "password": password,
        "email_confirm": True,
        "user_metadata": {"display_name": display_name or email.split("@")[0]},
    }
    headers = {
        "apikey": settings.supabase_service_role_key,
        "Authorization": f"Bearer {settings.supabase_service_role_key}",
        "Content-Type": "application/json",
    }
    try:
        response = httpx.post(url, json=payload, headers=headers, timeout=20)
    except httpx.HTTPError as exc:  # network problem talking to Supabase
        raise ApiError(502, "PROVISION_FAILED", "Could not reach the authentication service.") from exc

    body: dict[str, Any] = {}
    try:
        body = response.json()
    except ValueError:
        body = {}

    if response.status_code >= 400:
        message = str(body.get("msg") or body.get("message") or "Could not create the account.")
        if "already" in message.lower() or "registered" in message.lower():
            raise ApiError(409, "EMAIL_IN_USE", "An account with this email already exists.")
        raise ApiError(422, "PROVISION_FAILED", message)

    user_id = body.get("id") or body.get("user", {}).get("id")
    if not user_id:
        raise ApiError(502, "PROVISION_FAILED", "The authentication service returned no user id.")
    return UUID(str(user_id))


def _create_via_sql(db: Session, email: str, password: str, display_name: str) -> UUID:
    """Provision a GoTrue-compatible password account without the service-role key."""
    row = db.execute(
        text(
            """
            INSERT INTO auth.users (
                instance_id, id, aud, role, email, encrypted_password,
                email_confirmed_at, created_at, updated_at,
                raw_app_meta_data, raw_user_meta_data,
                -- GoTrue scans these into non-nullable strings: NULL makes every login
                -- fail with "Database error querying schema", so they are set to ''.
                confirmation_token, recovery_token, email_change, email_change_token_new
            ) VALUES (
                '00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated',
                :email, extensions.crypt(:password, extensions.gen_salt('bf')),
                now(), now(), now(),
                '{"provider":"email","providers":["email"]}'::jsonb,
                jsonb_build_object('display_name', CAST(:display_name AS text), 'email_verified', true),
                '', '', '', ''
            )
            RETURNING id
            """
        ),
        {"email": email, "password": password, "display_name": display_name},
    ).scalar_one()

    db.execute(
        text(
            """
            INSERT INTO auth.identities (
                id, user_id, identity_data, provider, provider_id,
                last_sign_in_at, created_at, updated_at
            ) VALUES (
                gen_random_uuid(), :user_id,
                jsonb_build_object(
                    'sub', CAST(:user_id_text AS text), 'email', CAST(:email AS text),
                    'email_verified', true, 'phone_verified', false
                ),
                'email', CAST(:user_id_text AS text), now(), now(), now()
            )
            """
        ),
        {"user_id": row, "user_id_text": str(row), "email": email},
    )
    return row


def create_account(
    db: Session,
    admin_id: UUID,
    *,
    email: str,
    password: str,
    role: str,
    shop_id: UUID | None,
    display_name: str | None,
    permissions: dict | None = None,
) -> dict[str, Any]:
    clear_rls_context(db)
    email = _normalise_email(email)
    if role not in ROLES:
        raise ApiError(422, "INVALID_ROLE", "Role must be developer, owner or employee.")
    if len(password or "") < 8:
        raise ApiError(422, "WEAK_PASSWORD", "Password must be at least 8 characters.")
    if role in ("owner", "employee") and shop_id is None:
        raise ApiError(422, "SHOP_REQUIRED", "Choose the business this account belongs to.")
    if role == "developer" and shop_id is not None:
        raise ApiError(422, "SHOP_NOT_ALLOWED", "A developer account cannot belong to a business.")

    if shop_id is not None:
        exists = db.execute(text("SELECT 1 FROM shops WHERE id = :sid"), {"sid": str(shop_id)}).scalar_one_or_none()
        if exists is None:
            raise ApiError(404, "SHOP_NOT_FOUND", "That business does not exist.")
        if role == "owner":
            taken = db.execute(
                text("SELECT 1 FROM shop_members WHERE shop_id = :sid AND role = 'owner' AND status = 'active'"),
                {"sid": str(shop_id)},
            ).scalar_one_or_none()
            if taken is not None:
                raise ApiError(409, "OWNER_EXISTS", "This business already has an active owner.")

    try:
        if _admin_api_configured():
            user_id = _create_via_admin_api(email, password, display_name)
            method = "admin_api"
        else:
            user_id = _create_via_sql(db, email, password, display_name)
            method = "direct"
    except IntegrityError as exc:
        db.rollback()
        raise ApiError(409, "EMAIL_IN_USE", "An account with this email already exists.") from exc

    try:
        if role == "developer":
            db.execute(
                text(
                    "INSERT INTO platform_admins (user_id, display_name, note) "
                    "VALUES (:uid, :name, 'created via developer console')"
                ),
                {"uid": str(user_id), "name": display_name or "Developer"},
            )
        else:
            db.execute(
                text(
                    """
                    INSERT INTO shop_members (shop_id, user_id, role, status, display_name, permissions)
                    VALUES (:sid, :uid, :role, 'active', :name, CAST(:permissions AS jsonb))
                    """
                ),
                {
                    "sid": str(shop_id),
                    "uid": str(user_id),
                    "role": role,
                    "name": display_name,
                    "permissions": _json(permissions),
                },
            )
        log_platform_action(
            db,
            admin_id,
            "account.create",
            affected_shop_id=shop_id,
            affected_user_id=user_id,
            meta={"email": email, "role": role, "method": method},
        )
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        constraint = getattr(getattr(exc.orig, "diag", None), "constraint_name", "") or ""
        logger.warning("membership_insert_failed", extra={"constraint": constraint})
        if "user_id" in constraint or "shop_id_user_id" in constraint:
            raise ApiError(409, "ACCOUNT_EXISTS", "This account is already linked to a business.") from exc
        raise ApiError(
            422,
            "MEMBERSHIP_REJECTED",
            f"The database rejected this account ({constraint or 'constraint'}).",
        ) from exc
    except Exception:
        db.rollback()
        raise

    logger.info("account_created", extra={"user_id": str(user_id), "role": role, "method": method})
    return {
        "user_id": str(user_id),
        "email": email,
        "role": role,
        "shop_id": str(shop_id) if shop_id else None,
        "display_name": display_name,
        "status": "active",
        "provisioning": method,
    }


def _json(value: dict | None) -> str:
    import json

    return json.dumps(value or {})


def list_accounts(db: Session) -> list[dict[str, Any]]:
    clear_rls_context(db)
    rows = db.execute(
        text(
            """
            SELECT sm.user_id, u.email, sm.role, sm.status, sm.display_name, sm.permissions,
                   sm.shop_id, s.name AS shop_name, sm.created_at, u.last_sign_in_at
            FROM shop_members sm
            JOIN shops s ON s.id = sm.shop_id
            LEFT JOIN auth.users u ON u.id = sm.user_id
            ORDER BY s.name, sm.role DESC, sm.created_at
            """
        )
    ).mappings().all()
    devs = db.execute(
        text(
            "SELECT pa.user_id, u.email, pa.display_name, pa.created_at, u.last_sign_in_at "
            "FROM platform_admins pa LEFT JOIN auth.users u ON u.id = pa.user_id ORDER BY pa.created_at"
        )
    ).mappings().all()

    out: list[dict[str, Any]] = [
        {
            "user_id": str(r["user_id"]),
            "email": r["email"],
            "role": r["role"],
            "status": r["status"],
            "display_name": r["display_name"],
            "permissions": r["permissions"] or {},
            "shop_id": str(r["shop_id"]),
            "shop_name": r["shop_name"],
            "created_at": r["created_at"],
            "last_sign_in_at": r["last_sign_in_at"],
        }
        for r in rows
    ]
    out.extend(
        {
            "user_id": str(r["user_id"]),
            "email": r["email"],
            "role": "developer",
            "status": "active",
            "display_name": r["display_name"],
            "permissions": {},
            "shop_id": None,
            "shop_name": None,
            "created_at": r["created_at"],
            "last_sign_in_at": r["last_sign_in_at"],
        }
        for r in devs
    )
    return out


def update_account(
    db: Session,
    admin_id: UUID,
    user_id: UUID,
    *,
    status: str | None = None,
    display_name: str | None = None,
    permissions: dict | None = None,
    role: str | None = None,
) -> dict[str, Any]:
    clear_rls_context(db)
    if status is not None and status not in ("active", "suspended"):
        raise ApiError(422, "INVALID_STATUS", "Status must be active or suspended.")
    if role is not None and role not in ("owner", "employee"):
        raise ApiError(422, "INVALID_ROLE", "A shop account can only be owner or employee.")

    member = db.execute(
        text("SELECT shop_id, role FROM shop_members WHERE user_id = :uid"), {"uid": str(user_id)}
    ).mappings().first()
    if member is None:
        raise ApiError(404, "ACCOUNT_NOT_FOUND", "That account is not a shop member.")
    if str(user_id) == str(admin_id):
        raise ApiError(409, "SELF_CHANGE", "You cannot change your own account here.")

    changes: dict[str, Any] = {}
    if status is not None:
        db.execute(
            text("UPDATE shop_members SET status = :status WHERE user_id = :uid"),
            {"status": status, "uid": str(user_id)},
        )
        changes["status"] = status
    if display_name is not None:
        db.execute(
            text("UPDATE shop_members SET display_name = :name WHERE user_id = :uid"),
            {"name": display_name.strip() or None, "uid": str(user_id)},
        )
        changes["display_name"] = display_name
    if permissions is not None:
        db.execute(
            text("UPDATE shop_members SET permissions = CAST(:p AS jsonb) WHERE user_id = :uid"),
            {"p": _json(permissions), "uid": str(user_id)},
        )
        changes["permissions"] = permissions
    if role is not None:
        if role == "owner":
            taken = db.execute(
                text(
                    "SELECT 1 FROM shop_members WHERE shop_id = :sid AND role = 'owner' "
                    "AND status = 'active' AND user_id <> :uid"
                ),
                {"sid": str(member["shop_id"]), "uid": str(user_id)},
            ).scalar_one_or_none()
            if taken is not None:
                raise ApiError(409, "OWNER_EXISTS", "That business already has an active owner.")
        db.execute(
            text("UPDATE shop_members SET role = :role WHERE user_id = :uid"),
            {"role": role, "uid": str(user_id)},
        )
        changes["role"] = role

    log_platform_action(
        db,
        admin_id,
        "account.update",
        affected_shop_id=member["shop_id"],
        affected_user_id=user_id,
        meta=changes,
    )
    db.commit()
    logger.info("account_updated", extra={"user_id": str(user_id), "changes": list(changes)})
    return {"user_id": str(user_id), "changes": changes}
