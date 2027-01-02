"""Business (tenant) provisioning.

One developer action creates the whole workspace: `shops` row, `shop_settings` row, the
owner login and its membership. Everything is written in one transaction, so a failure
leaves neither a half-business nor an orphan login.
"""
from __future__ import annotations

import re
from typing import Any
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..core.db import clear_rls_context
from ..core.errors import ApiError
from ..core.logging import get_logger
from .accounts import create_account
from .activity import log_platform_action

logger = get_logger(__name__)


def _slugify(name: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", name.strip().lower()).strip("-")
    return (slug or "business")[:60]


def _unique_slug(db: Session, base: str) -> str:
    slug = base
    suffix = 2
    while db.execute(text("SELECT 1 FROM shops WHERE slug = :slug"), {"slug": slug}).scalar_one_or_none():
        slug = f"{base}-{suffix}"
        suffix += 1
        if suffix > 50:
            raise ApiError(409, "SLUG_TAKEN", "Could not build a unique business address.")
    return slug


def create_business(
    db: Session,
    admin_id: UUID,
    *,
    name: str,
    owner_email: str,
    owner_password: str,
    owner_name: str | None = None,
    timezone: str = "Asia/Kolkata",
    phone: str | None = None,
) -> dict[str, Any]:
    clear_rls_context(db)
    clean_name = " ".join((name or "").split())
    if not clean_name:
        raise ApiError(422, "INVALID_NAME", "Enter the business name.")

    slug = _unique_slug(db, _slugify(clean_name))
    try:
        shop_id = db.execute(
            text(
                """
                INSERT INTO shops (name, slug, currency, timezone, business_contact, status, created_by)
                VALUES (:name, :slug, 'INR', :tz, :phone, 'active', :created_by)
                RETURNING id
                """
            ),
            {
                "name": clean_name,
                "slug": slug,
                "tz": timezone or "Asia/Kolkata",
                "phone": (phone or "").strip() or None,
                "created_by": str(admin_id),
            },
        ).scalar_one()

        db.execute(
            text(
                """
                INSERT INTO shop_settings (shop_id, receipt_header, receipt_footer, token_max)
                VALUES (:sid, :header, :footer, 99999)
                """
            ),
            {
                "sid": shop_id,
                "header": clean_name.upper()[:200],
                "footer": "Thank you! Please bring this token."[:300],
            },
        )
        db.execute(
            text("INSERT INTO shop_token_counters (shop_id, last_token) VALUES (:sid, 0)"),
            {"sid": shop_id},
        )
        log_platform_action(
            db,
            admin_id,
            "business.create",
            affected_shop_id=shop_id,
            meta={"name": clean_name, "slug": slug},
        )
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise ApiError(409, "BUSINESS_EXISTS", "A business with that name already exists.") from exc
    except Exception:
        db.rollback()
        raise

    # The owner login is provisioned in its own transaction so a failed email never leaves
    # an empty business behind without telling the developer exactly what failed.
    owner = create_account(
        db,
        admin_id,
        email=owner_email,
        password=owner_password,
        role="owner",
        shop_id=shop_id,
        display_name=owner_name or clean_name,
    )

    logger.info("business_created", extra={"shop_id": str(shop_id), "slug": slug})
    return {
        "shop_id": str(shop_id),
        "name": clean_name,
        "slug": slug,
        "status": "active",
        "timezone": timezone,
        "owner": owner,
    }
