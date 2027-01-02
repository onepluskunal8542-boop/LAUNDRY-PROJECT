"""Append-only logging helpers.

Two trails, both written inside the caller's transaction where possible:

* `activity_logs` — shop-level history (order created, payment confirmed, order closed,
  settings changed). Readable by the shop owner; never by employees.
* `platform_audit_logs` — every sensitive developer action (account created, account
  suspended, business suspended, data inspected).

Logging must never break the operation that is being logged, so failures are swallowed and
recorded in the server log only.
"""
from __future__ import annotations

import json
from typing import Any
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.orm import Session

from ..core.logging import get_logger
from ..dependencies.auth import AuthContext

logger = get_logger(__name__)


def _insert(db: Session, sql: str, params: dict[str, Any]) -> None:
    try:
        with db.begin_nested():
            db.execute(text(sql), params)
    except Exception as exc:  # pragma: no cover - defensive
        logger.warning("activity_log_failed", extra={"error": type(exc).__name__})


def log_activity(
    db: Session,
    auth: AuthContext | None,
    action: str,
    *,
    entity_type: str | None = None,
    entity_id: UUID | str | None = None,
    meta: dict[str, Any] | None = None,
) -> None:
    if auth is None or auth.shop_id is None:
        return
    _insert(
        db,
        """
        INSERT INTO activity_logs (shop_id, user_id, actor_role, action, entity_type, entity_id, meta)
        VALUES (:shop_id, :user_id, :role, :action, :entity_type, :entity_id, CAST(:meta AS jsonb))
        """,
        {
            "shop_id": str(auth.shop_id),
            "user_id": str(auth.user_id),
            "role": auth.role,
            "action": action,
            "entity_type": entity_type,
            "entity_id": str(entity_id) if entity_id else None,
            "meta": json.dumps(meta or {}),
        },
    )


def log_platform_action(
    db: Session,
    developer_id: UUID,
    action: str,
    *,
    affected_shop_id: UUID | str | None = None,
    affected_user_id: UUID | str | None = None,
    meta: dict[str, Any] | None = None,
) -> None:
    _insert(
        db,
        """
        INSERT INTO platform_audit_logs (developer_id, action, affected_shop_id, affected_user_id, meta)
        VALUES (:developer_id, :action, :shop_id, :user_id, CAST(:meta AS jsonb))
        """,
        {
            "developer_id": str(developer_id),
            "action": action,
            "shop_id": str(affected_shop_id) if affected_shop_id else None,
            "user_id": str(affected_user_id) if affected_user_id else None,
            "meta": json.dumps(meta or {}, default=str),
        },
    )


def recent_activity(db: Session, shop_id: UUID, limit: int = 50) -> list[dict[str, Any]]:
    rows = db.execute(
        text(
            """
            SELECT a.id, a.action, a.entity_type, a.entity_id, a.actor_role, a.meta, a.created_at,
                   sm.display_name, sm.role
            FROM activity_logs a
            LEFT JOIN shop_members sm ON sm.user_id = a.user_id
            WHERE a.shop_id = :shop_id
            ORDER BY a.created_at DESC
            LIMIT :limit
            """
        ),
        {"shop_id": str(shop_id), "limit": limit},
    ).mappings().all()
    return [
        {
            "id": str(r["id"]),
            "action": r["action"],
            "entity_type": r["entity_type"],
            "entity_id": str(r["entity_id"]) if r["entity_id"] else None,
            "actor_role": r["actor_role"],
            "actor": r["display_name"] or (r["role"] or r["actor_role"] or "staff"),
            "meta": r["meta"] or {},
            "created_at": r["created_at"],
        }
        for r in rows
    ]


def record_error_event(
    *,
    request_id: str | None,
    method: str | None,
    path: str | None,
    status_code: int | None,
    code: str | None,
    message: str | None,
) -> None:
    """Persist a failed request for the developer monitoring view (best effort, own session)."""
    try:
        from ..core.db import get_engine
        from sqlalchemy.orm import Session as _Session

        engine = get_engine()
        if engine is None:
            return
        with _Session(bind=engine) as session:
            session.execute(
                text(
                    """
                    INSERT INTO error_events (request_id, method, path, status_code, code, message)
                    VALUES (:request_id, :method, :path, :status_code, :code, :message)
                    """
                ),
                {
                    "request_id": request_id,
                    "method": method,
                    "path": path,
                    "status_code": status_code,
                    "code": code,
                    "message": (message or "")[:500],
                },
            )
            session.commit()
    except Exception as exc:  # pragma: no cover - monitoring must never break a request
        logger.warning("error_event_failed", extra={"error": type(exc).__name__})
