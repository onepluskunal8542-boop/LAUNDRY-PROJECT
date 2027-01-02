"""Developer console queries: businesses, platform-wide numbers, monitoring and audit.

Everything here is only reachable through `require_platform_admin`, and every mutating call
writes a `platform_audit_logs` row before it commits.
"""
from __future__ import annotations

from decimal import Decimal
from typing import Any
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.orm import Session

from ..core.db import clear_rls_context
from ..core.errors import ApiError
from ..core.logging import get_logger
from .activity import log_platform_action

logger = get_logger(__name__)

_BUSINESS_SQL = """
WITH pay AS (
  SELECT shop_id,
         COALESCE(SUM(amount) FILTER (
             WHERE (created_at AT TIME ZONE :tz)::date = (now() AT TIME ZONE :tz)::date
         ), 0)::numeric(12,2) AS collected_today,
         COALESCE(SUM(amount) FILTER (
             WHERE date_trunc('month', created_at AT TIME ZONE :tz)
                 = date_trunc('month', now() AT TIME ZONE :tz)
         ), 0)::numeric(12,2) AS collected_this_month,
         COALESCE(SUM(amount), 0)::numeric(12,2) AS collected_total
  FROM payments GROUP BY shop_id
), ord AS (
  SELECT shop_id,
         count(*) AS order_count,
         count(*) FILTER (WHERE status = 'OPEN') AS open_orders,
         COALESCE(SUM(estimated_total), 0)::numeric(12,2) AS order_value
  FROM orders GROUP BY shop_id
), mem AS (
  SELECT shop_id,
         count(*) FILTER (WHERE role = 'owner' AND status = 'active') AS owners,
         count(*) FILTER (WHERE role = 'employee' AND status = 'active') AS employees
  FROM shop_members GROUP BY shop_id
)
SELECT s.id, s.name, s.slug, s.status, s.created_at, s.timezone,
       COALESCE(pay.collected_today, 0) AS collected_today,
       COALESCE(pay.collected_this_month, 0) AS collected_this_month,
       COALESCE(pay.collected_total, 0) AS collected_total,
       COALESCE(ord.order_count, 0) AS order_count,
       COALESCE(ord.open_orders, 0) AS open_orders,
       COALESCE(ord.order_value, 0) AS order_value,
       COALESCE(mem.owners, 0) AS owners,
       COALESCE(mem.employees, 0) AS employees,
       u.email AS owner_email
FROM shops s
LEFT JOIN pay ON pay.shop_id = s.id
LEFT JOIN ord ON ord.shop_id = s.id
LEFT JOIN mem ON mem.shop_id = s.id
LEFT JOIN shop_members sm ON sm.shop_id = s.id AND sm.role = 'owner'
LEFT JOIN auth.users u ON u.id = sm.user_id
ORDER BY s.created_at
"""


def list_businesses(db: Session) -> list[dict[str, Any]]:
    clear_rls_context(db)
    rows = db.execute(text(_BUSINESS_SQL), {"tz": "Asia/Kolkata"}).mappings().all()
    return [_business_row(r) for r in rows]


def _business_row(r) -> dict[str, Any]:
    return {
        "shop_id": str(r["id"]),
        "name": r["name"],
        "slug": r["slug"],
        "status": r["status"],
        "timezone": r["timezone"],
        "created_at": r["created_at"],
        "owner_email": r["owner_email"],
        "collected_today": r["collected_today"] or Decimal("0.00"),
        "collected_this_month": r["collected_this_month"] or Decimal("0.00"),
        "collected_total": r["collected_total"] or Decimal("0.00"),
        "order_count": int(r["order_count"] or 0),
        "open_orders": int(r["open_orders"] or 0),
        "order_value": r["order_value"] or Decimal("0.00"),
        "owners": int(r["owners"] or 0),
        "employees": int(r["employees"] or 0),
    }


def business_detail(db: Session, shop_id: UUID) -> dict[str, Any]:
    clear_rls_context(db)
    row = db.execute(text(_BUSINESS_SQL + " "), {"tz": "Asia/Kolkata"}).mappings().all()
    match = next((r for r in row if str(r["id"]) == str(shop_id)), None)
    if match is None:
        raise ApiError(404, "SHOP_NOT_FOUND", "That business does not exist.")

    members = db.execute(
        text(
            """
            SELECT sm.user_id, sm.role, sm.status, sm.display_name, sm.permissions, sm.created_at,
                   u.email, u.last_sign_in_at
            FROM shop_members sm LEFT JOIN auth.users u ON u.id = sm.user_id
            WHERE sm.shop_id = :shop_id
            ORDER BY sm.role DESC, sm.created_at
            """
        ),
        {"shop_id": str(shop_id)},
    ).mappings().all()

    recent_orders = db.execute(
        text(
            """
            SELECT o.token_number, o.status, o.estimated_total, o.received_at, c.full_name
            FROM orders o JOIN customers c ON c.id = o.customer_id
            WHERE o.shop_id = :shop_id
            ORDER BY o.received_at DESC LIMIT 10
            """
        ),
        {"shop_id": str(shop_id)},
    ).mappings().all()

    monthly = db.execute(
        text(
            """
            SELECT to_char(date_trunc('month', (p.created_at AT TIME ZONE s.timezone)), 'YYYY-MM') AS month,
                   SUM(p.amount)::numeric(12,2) AS collected, count(*) AS payment_count
            FROM payments p JOIN shops s ON s.id = p.shop_id
            WHERE p.shop_id = :shop_id
            GROUP BY 1 ORDER BY 1 DESC LIMIT 6
            """
        ),
        {"shop_id": str(shop_id)},
    ).mappings().all()

    detail = _business_row(match)
    detail["members"] = [
        {
            "user_id": str(m["user_id"]),
            "email": m["email"],
            "role": m["role"],
            "status": m["status"],
            "display_name": m["display_name"],
            "permissions": m["permissions"] or {},
            "created_at": m["created_at"],
            "last_sign_in_at": m["last_sign_in_at"],
        }
        for m in members
    ]
    detail["recent_orders"] = [
        {
            "token_display": f"{int(o['token_number']):05d}",
            "status": o["status"],
            "estimated_total": o["estimated_total"],
            "received_at": o["received_at"],
            "customer_name": o["full_name"],
        }
        for o in recent_orders
    ]
    detail["monthly_history"] = [
        {"month": m["month"], "collected": m["collected"], "payment_count": int(m["payment_count"])} for m in monthly
    ]
    return detail


def set_business_status(db: Session, developer_id: UUID, shop_id: UUID, status: str) -> dict[str, Any]:
    clear_rls_context(db)
    if status not in ("active", "suspended"):
        raise ApiError(422, "INVALID_STATUS", "Status must be active or suspended.")
    exists = db.execute(text("SELECT name FROM shops WHERE id = :sid"), {"sid": str(shop_id)}).mappings().first()
    if exists is None:
        raise ApiError(404, "SHOP_NOT_FOUND", "That business does not exist.")
    db.execute(text("UPDATE shops SET status = :status, updated_at = now() WHERE id = :sid"), {"status": status, "sid": str(shop_id)})
    log_platform_action(db, developer_id, "business.status", affected_shop_id=shop_id, meta={"status": status, "name": exists["name"]})
    db.commit()
    logger.info("business_status_changed", extra={"shop_id": str(shop_id), "status": status})
    return {"shop_id": str(shop_id), "status": status, "name": exists["name"]}


def monitoring(db: Session) -> dict[str, Any]:
    clear_rls_context(db)
    errors = db.execute(
        text(
            """
            SELECT count(*) FILTER (WHERE created_at > now() - interval '24 hours') AS last_24h,
                   count(*) FILTER (WHERE created_at > now() - interval '7 days') AS last_7d
            FROM error_events
            """
        )
    ).mappings().one()
    recent = db.execute(
        text(
            """
            SELECT request_id, method, path, status_code, code, message, created_at
            FROM error_events ORDER BY created_at DESC LIMIT 25
            """
        )
    ).mappings().all()
    shops = db.execute(
        text("SELECT count(*) FILTER (WHERE status = 'active') AS active, count(*) AS total FROM shops")
    ).mappings().one()
    accounts = db.execute(
        text(
            """
            SELECT count(*) FILTER (WHERE role = 'owner' AND status = 'active') AS owners,
                   count(*) FILTER (WHERE role = 'employee' AND status = 'active') AS employees,
                   count(*) FILTER (WHERE status = 'suspended') AS suspended
            FROM shop_members
            """
        )
    ).mappings().one()
    auth_failures = db.execute(
        text(
            "SELECT count(*) FROM error_events WHERE status_code = 401 AND created_at > now() - interval '24 hours'"
        )
    ).scalar_one()
    payment_failures = db.execute(
        text(
            "SELECT count(*) FROM error_events WHERE path LIKE '%/payments' AND status_code >= 400 "
            "AND created_at > now() - interval '24 hours'"
        )
    ).scalar_one()

    return {
        "errors_last_24h": int(errors["last_24h"] or 0),
        "errors_last_7d": int(errors["last_7d"] or 0),
        "auth_failures_last_24h": int(auth_failures or 0),
        "payment_failures_last_24h": int(payment_failures or 0),
        "active_businesses": int(shops["active"] or 0),
        "total_businesses": int(shops["total"] or 0),
        "active_owners": int(accounts["owners"] or 0),
        "active_employees": int(accounts["employees"] or 0),
        "suspended_accounts": int(accounts["suspended"] or 0),
        "recent_errors": [
            {
                "request_id": r["request_id"],
                "method": r["method"],
                "path": r["path"],
                "status_code": r["status_code"],
                "code": r["code"],
                "message": r["message"],
                "created_at": r["created_at"],
            }
            for r in recent
        ],
    }


def audit_trail(db: Session, limit: int = 50) -> list[dict[str, Any]]:
    clear_rls_context(db)
    rows = db.execute(
        text(
            """
            SELECT a.id, a.action, a.affected_shop_id, a.affected_user_id, a.meta, a.created_at,
                   u.email AS developer_email, s.name AS shop_name
            FROM platform_audit_logs a
            LEFT JOIN auth.users u ON u.id = a.developer_id
            LEFT JOIN shops s ON s.id = a.affected_shop_id
            ORDER BY a.created_at DESC
            LIMIT :limit
            """
        ),
        {"limit": max(1, min(limit, 200))},
    ).mappings().all()
    return [
        {
            "id": str(r["id"]),
            "action": r["action"],
            "developer": r["developer_email"],
            "shop_id": str(r["affected_shop_id"]) if r["affected_shop_id"] else None,
            "shop_name": r["shop_name"],
            "user_id": str(r["affected_user_id"]) if r["affected_user_id"] else None,
            "meta": r["meta"] or {},
            "created_at": r["created_at"],
        }
        for r in rows
    ]
