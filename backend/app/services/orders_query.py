"""Search/list, receipt generation and dashboard aggregates (Phases 2-3)."""
from datetime import date, datetime, timezone
from decimal import Decimal
from urllib.parse import quote
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.orm import Session

from ..core.errors import ApiError
from ..core.logging import get_logger
from ..dependencies.auth import AuthContext
from ..models import Shop, ShopSettings
from ..models.orders import Order
from ..schemas.order import (
    DashboardOut,
    OrderListItem,
    OrderListOut,
    ReceiptOut,
    SettingsUpdateIn,
)
from ..schemas.shop import MeResponse
from .order import get_order, token_display

logger = get_logger(__name__)

_LIST_SQL = """
SELECT o.id, o.token_number, o.status, o.estimated_total, o.received_at, o.expected_delivery_date,
       c.full_name, c.phone_e164,
       COALESCE(SUM(p.amount), 0)::numeric(12,2) AS total_received
FROM orders o
JOIN customers c ON c.id = o.customer_id
LEFT JOIN payments p ON p.order_id = o.id
WHERE o.shop_id = :shop_id
  AND (CAST(:status_filter AS text) IS NULL OR o.status = CAST(:status_filter AS text))
  AND (CAST(:q AS text) IS NULL OR o.token_number::text = CAST(:q_exact AS text)
       OR c.full_name ILIKE CAST(:q_like AS text)
       OR c.phone_e164 LIKE CAST(:q_phone AS text))
GROUP BY o.id, c.full_name, c.phone_e164
ORDER BY o.received_at DESC
LIMIT :limit OFFSET :offset
"""


def _to_list_item(row) -> OrderListItem:
    total_received = row["total_received"] or Decimal("0.00")
    return OrderListItem(
        id=row["id"],
        token_number=row["token_number"],
        token_display=token_display(row["token_number"]),
        status=row["status"],
        customer_name=row["full_name"],
        customer_phone=row["phone_e164"],
        estimated_total=row["estimated_total"],
        total_received=total_received,
        remaining_balance=(row["estimated_total"] - total_received).quantize(Decimal("0.01")),
        received_at=row["received_at"],
        expected_delivery_date=row["expected_delivery_date"],
    )


def _params(auth: AuthContext, query: str | None, status: str | None) -> dict:
    q = (query or "").strip()
    params: dict = {"shop_id": str(auth.shop_id)}
    if not q:
        params.update({"q": None, "q_exact": None, "q_like": None, "q_phone": None})
    else:
        digits = "".join(ch for ch in q if ch.isdigit())
        params.update(
            {
                "q": q,
                "q_exact": str(int(digits)) if digits and len(digits) <= 5 else None,
                "q_like": f"%{q}%",
                "q_phone": f"%{digits}%" if digits else f"%{q}%",
            }
        )
    params["status_filter"] = status
    return params


def search_orders(
    db: Session,
    auth: AuthContext,
    query: str | None = None,
    status: str | None = None,
    limit: int = 25,
    offset: int = 0,
) -> OrderListOut:
    if status is not None and status not in ("OPEN", "CLOSED"):
        raise ApiError(422, "INVALID_STATUS", "Status must be OPEN or CLOSED.")
    limit = max(1, min(limit, 100))
    offset = max(0, offset)
    params = _params(auth, query, status)
    rows = db.execute(text(_LIST_SQL), {**params, "limit": limit, "offset": offset}).mappings().all()
    total = db.execute(
        text(
            """
            SELECT count(*) FROM orders o JOIN customers c ON c.id = o.customer_id
            WHERE o.shop_id = :shop_id
              AND (CAST(:status_filter AS text) IS NULL OR o.status = CAST(:status_filter AS text))
              AND (CAST(:q AS text) IS NULL OR o.token_number::text = CAST(:q_exact AS text)
                   OR c.full_name ILIKE CAST(:q_like AS text) OR c.phone_e164 LIKE CAST(:q_phone AS text))
            """
        ),
        params,
    ).scalar_one()
    return OrderListOut(items=[_to_list_item(r) for r in rows], total=int(total))


def build_receipt(db: Session, auth: AuthContext, order_id: UUID) -> ReceiptOut:
    order = get_order(db, auth, order_id)
    settings = db.get(ShopSettings, auth.shop_id)
    header = settings.receipt_header if settings else "LAUNDRY RECEIPT"
    footer = settings.receipt_footer if settings else ""

    lines = [header, "", f"Token: {order.token_display}", f"Name: {order.customer.full_name}"]
    lines.append("")
    for item in order.items:
        lines.append(f"{item.quantity} x {item.item_name}")
    lines.extend(
        [
            "",
            f"Total: Rs {order.estimated_total:,.2f}",
            f"Paid: Rs {order.total_received:,.2f}",
            f"Balance: Rs {order.remaining_balance:,.2f}",
            f"Delivery: {order.expected_delivery_date:%d-%b-%Y}",
        ]
    )
    if footer:
        lines.extend(["", footer])

    message = "\n".join(lines)
    phone_digits = order.customer.phone_e164.lstrip("+")
    wa_url = f"https://wa.me/{phone_digits}?text={quote(message, safe='')}"
    return ReceiptOut(
        order_id=order.id,
        token_display=order.token_display,
        message=message,
        wa_url=wa_url,
        phone_e164=order.customer.phone_e164,
    )


def mark_receipt_sent(db: Session, auth: AuthContext, order_id: UUID) -> None:
    """Owner-confirmed record that the receipt was sent manually. Never inferred."""
    order = db.execute(
        text(
            """
            UPDATE orders SET receipt_sent_at = now()
            WHERE id = :order_id AND shop_id = :shop_id AND receipt_sent_at IS NULL
            RETURNING id
            """
        ),
        {"order_id": str(order_id), "shop_id": str(auth.shop_id)},
    ).scalar_one_or_none()
    if order is None:
        exists = db.get(Order, order_id)
        if exists is None or exists.shop_id != auth.shop_id:
            db.rollback()
            raise ApiError(404, "ORDER_NOT_FOUND", "Order not found.")
    db.commit()


def dashboard(db: Session, auth: AuthContext) -> DashboardOut:
    summary = db.execute(
        text(
            """
            SELECT
              count(*) FILTER (WHERE o.status = 'OPEN') AS open_orders,
              count(*) FILTER (WHERE o.status = 'CLOSED') AS closed_orders,
              COALESCE(SUM(CASE WHEN o.status = 'OPEN'
                    THEN o.estimated_total - COALESCE(pd.received, 0) ELSE 0 END), 0)::numeric(12,2) AS outstanding,
              count(*) FILTER (WHERE o.received_at >= date_trunc('day', now())) AS orders_today
            FROM orders o
            LEFT JOIN (SELECT order_id, SUM(amount) AS received FROM payments GROUP BY order_id) pd
                   ON pd.order_id = o.id
            WHERE o.shop_id = :shop_id
            """
        ),
        {"shop_id": str(auth.shop_id)},
    ).mappings().one()

    collected = db.execute(
        text(
            """
            SELECT COALESCE(SUM(amount), 0)::numeric(12,2) FROM payments
            WHERE shop_id = :shop_id AND created_at >= date_trunc('day', now())
            """
        ),
        {"shop_id": str(auth.shop_id)},
    ).scalar_one()

    recent = search_orders(db, auth, status=None, limit=5)
    return DashboardOut(
        open_orders=int(summary["open_orders"]),
        closed_orders=int(summary["closed_orders"]),
        outstanding_balance=summary["outstanding"] or Decimal("0.00"),
        collected_today=collected or Decimal("0.00"),
        orders_today=int(summary["orders_today"]),
        recent_orders=recent.items,
    )


def update_settings(db: Session, auth: AuthContext, payload: SettingsUpdateIn) -> MeResponse:
    shop = db.get(Shop, auth.shop_id)
    settings = db.get(ShopSettings, auth.shop_id)
    if shop is None or settings is None:
        raise ApiError(404, "SHOP_NOT_FOUND", "Shop configuration is incomplete.")

    if payload.shop_name is not None:
        shop.name = payload.shop_name
    if payload.receipt_header is not None:
        settings.receipt_header = payload.receipt_header
    if payload.receipt_footer is not None:
        settings.receipt_footer = payload.receipt_footer
    if payload.upi_id is not None:
        settings.upi_id = payload.upi_id.strip() or None

    db.commit()
    logger.info("settings_updated", extra={"shop_id": str(auth.shop_id)})
    from . import shop as shop_service

    return shop_service.to_me(db, auth, settings, shop=shop)
