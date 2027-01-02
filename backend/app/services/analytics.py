"""Money analytics computed in the business timezone.

"Collection" always means money actually recorded as received (rows in `payments`), never
the value of orders. Every figure here is computed in SQL so it cannot drift from the data.
"""
from __future__ import annotations

from decimal import Decimal
from typing import Any
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.orm import Session

from ..dependencies.auth import AuthContext

_MONTHLY_SQL = """
SELECT to_char(date_trunc('month', (p.created_at AT TIME ZONE s.timezone)), 'YYYY-MM') AS month,
       COALESCE(SUM(p.amount), 0)::numeric(12,2) AS collected,
       count(*) AS payment_count
FROM payments p
JOIN shops s ON s.id = p.shop_id
WHERE p.shop_id = :shop_id
GROUP BY 1
ORDER BY 1 DESC
LIMIT :months
"""

_TOTALS_SQL = """
SELECT
  COALESCE(SUM(p.amount) FILTER (
      WHERE (p.created_at AT TIME ZONE s.timezone)::date = (now() AT TIME ZONE s.timezone)::date
  ), 0)::numeric(12,2) AS collected_today,
  COALESCE(SUM(p.amount) FILTER (
      WHERE date_trunc('month', p.created_at AT TIME ZONE s.timezone)
          = date_trunc('month', now() AT TIME ZONE s.timezone)
  ), 0)::numeric(12,2) AS collected_this_month
FROM payments p
JOIN shops s ON s.id = p.shop_id
WHERE p.shop_id = :shop_id
"""

_OUTSTANDING_SQL = """
SELECT COALESCE(SUM(o.estimated_total - COALESCE(pd.received, 0)), 0)::numeric(12,2) AS outstanding,
       count(*) FILTER (WHERE o.status = 'OPEN') AS open_orders,
       count(*) FILTER (WHERE o.status = 'CLOSED') AS closed_orders
FROM orders o
LEFT JOIN (SELECT order_id, SUM(amount) AS received FROM payments GROUP BY order_id) pd
       ON pd.order_id = o.id
WHERE o.shop_id = :shop_id
"""


def monthly_collections(db: Session, shop_id: UUID, months: int = 6) -> list[dict[str, Any]]:
    rows = db.execute(
        text(_MONTHLY_SQL), {"shop_id": str(shop_id), "months": max(1, min(months, 36))}
    ).mappings().all()
    return [
        {
            "month": r["month"],
            "collected": r["collected"] or Decimal("0.00"),
            "payment_count": int(r["payment_count"] or 0),
        }
        for r in rows
    ]


def owner_overview(db: Session, auth: AuthContext, months: int = 6) -> dict[str, Any]:
    """Everything the owner dashboard shows: collections, history, balances and counts."""
    totals = db.execute(text(_TOTALS_SQL), {"shop_id": str(auth.shop_id)}).mappings().one()
    counts = db.execute(text(_OUTSTANDING_SQL), {"shop_id": str(auth.shop_id)}).mappings().one()
    history = monthly_collections(db, auth.shop_id, months=months)

    previous_month = None
    for entry in history:
        if entry["month"] != _current_month_key(db, auth.shop_id):
            previous_month = entry
            break

    return {
        "collected_today": totals["collected_today"] or Decimal("0.00"),
        "collected_this_month": totals["collected_this_month"] or Decimal("0.00"),
        "collected_previous_month": previous_month["collected"] if previous_month else Decimal("0.00"),
        "outstanding_balance": counts["outstanding"] or Decimal("0.00"),
        "open_orders": int(counts["open_orders"] or 0),
        "closed_orders": int(counts["closed_orders"] or 0),
        "monthly_history": history,
    }


def _current_month_key(db: Session, shop_id: UUID) -> str:
    return db.execute(
        text(
            "SELECT to_char(date_trunc('month', now() AT TIME ZONE timezone), 'YYYY-MM') "
            "FROM shops WHERE id = :shop_id"
        ),
        {"shop_id": str(shop_id)},
    ).scalar_one()
