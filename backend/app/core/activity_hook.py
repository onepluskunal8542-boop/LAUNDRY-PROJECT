"""Thin bridge so the error handlers can record failures without importing services.

Kept separate to avoid a circular import: `services.activity` imports the auth context,
which imports `core.errors`. This module only touches the database engine.
"""
from __future__ import annotations

from typing import TYPE_CHECKING

from .logging import get_logger

if TYPE_CHECKING:  # pragma: no cover
    from fastapi import Request

logger = get_logger(__name__)


def record_error(request: "Request", status_code: int, code: str, message: str) -> None:
    """Store a failed request for the developer monitoring view. Never raises."""
    try:
        from ..services.activity import record_error_event

        record_error_event(
            request_id=getattr(request.state, "request_id", None),
            method=request.method,
            path=request.url.path,
            status_code=status_code,
            code=code,
            message=message,
        )
    except Exception as exc:  # pragma: no cover - monitoring is best effort
        logger.warning("error_hook_failed", extra={"error": type(exc).__name__})
