"""Order endpoints (Phase 1: creation with atomic token allocation)."""
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Header, Request, Response, status
from sqlalchemy.orm import Session

from ..core.db import get_db
from ..core.errors import ApiError
from ..dependencies.auth import (
    PERM_ANALYTICS,
    PERM_CLOSE_ORDER,
    PERM_VERIFY_UPI,
    AuthContext,
    get_auth_context,
    require_permission,
)
from ..schemas.order import (
    DashboardOut,
    OrderCreateIn,
    OrderListOut,
    OrderOut,
    PaymentCreateIn,
    ReceiptOut,
    TokenPreviewOut,
)
from ..services import analytics
from ..services import order as order_service
from ..services import orders_query
from ..services import payment as payment_service
from ..services import upi_qr

router = APIRouter(tags=["orders"])


@router.get("/orders/next-token-preview", response_model=TokenPreviewOut)
def next_token_preview(
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(get_auth_context),
) -> TokenPreviewOut:
    """Preview the token the next order would receive. Does not reserve it."""
    return order_service.preview_next_token(db, auth)


@router.post("/orders", response_model=OrderOut, status_code=status.HTTP_201_CREATED)
def create_order(
    payload: OrderCreateIn,
    request: Request,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(get_auth_context),
) -> OrderOut:
    if idempotency_key is not None:
        idempotency_key = idempotency_key.strip()
        if not (8 <= len(idempotency_key) <= 128):
            raise ApiError(422, "INVALID_IDEMPOTENCY_KEY", "Idempotency-Key must be 8-128 characters.")
    return order_service.create_order(db, auth, payload, idempotency_key)


@router.get("/orders", response_model=OrderListOut)
def list_orders(
    q: str | None = None,
    status_filter: str | None = None,
    limit: int = 25,
    offset: int = 0,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(get_auth_context),
) -> OrderListOut:
    """Search by token number, customer name or phone; newest first."""
    return orders_query.search_orders(db, auth, q, status_filter, limit, offset)


@router.get("/dashboard", response_model=DashboardOut)
def read_dashboard(
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_permission(PERM_ANALYTICS)),
) -> DashboardOut:
    """Shop-wide money figures. Employees are refused here on purpose (Part 3C)."""
    return orders_query.dashboard(db, auth)


@router.get("/analytics/monthly")
def read_monthly_analytics(
    months: int = 6,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_permission(PERM_ANALYTICS)),
) -> dict:
    """Confirmed collections by month in the business timezone, plus balances and counts."""
    return analytics.owner_overview(db, auth, months=months)


@router.get("/orders/{order_id}", response_model=OrderOut)
def read_order(
    order_id: UUID,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(get_auth_context),
) -> OrderOut:
    return order_service.get_order(db, auth, order_id)


@router.get("/orders/{order_id}/receipt", response_model=ReceiptOut)
def read_receipt(
    order_id: UUID,
    template: Literal["order", "delivery"] = "order",
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(get_auth_context),
) -> ReceiptOut:
    """Server-built WhatsApp text and click-to-chat URL. Nothing is sent automatically.

    `template=order` -> Template A (new-order receipt, the default kept for older builds).
    `template=delivery` -> Template B, allowed only once the order is closed.
    """
    return orders_query.build_receipt(db, auth, order_id, template=template)


@router.post("/orders/{order_id}/receipt-sent", status_code=status.HTTP_204_NO_CONTENT)
def mark_receipt_sent(
    order_id: UUID,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(get_auth_context),
) -> None:
    orders_query.mark_receipt_sent(db, auth, order_id)


@router.get("/orders/{order_id}/upi-qr")
def read_upi_qr(
    order_id: UUID,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(get_auth_context),
) -> Response:
    """QR image for this order: the owner's uploaded QR, else one generated per order."""
    data, mime, source = upi_qr.order_qr_image(db, auth, order_id)
    return Response(
        content=data,
        media_type=mime,
        headers={"Cache-Control": "no-store", "X-QR-Source": source},
    )


@router.get("/orders/{order_id}/upi-link")
def read_upi_link(
    order_id: UUID,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(get_auth_context),
) -> dict:
    """The raw UPI intent (when a UPI ID exists) plus the QR source, for the pay button."""
    return upi_qr.upi_link(db, auth, order_id)


@router.post("/orders/{order_id}/payments", response_model=OrderOut, status_code=status.HTTP_201_CREATED)
def record_payment(
    order_id: UUID,
    payload: PaymentCreateIn,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(get_auth_context),
) -> OrderOut:
    if not idempotency_key:
        raise ApiError(422, "MISSING_IDEMPOTENCY_KEY", "A payment must include an Idempotency-Key header.")
    # Verifying a UPI transfer is a permission, not a UI toggle: an employee without it
    # can still take cash, but cannot mark a UPI payment as received.
    if payload.method == "UPI" and not auth.can(PERM_VERIFY_UPI):
        raise ApiError(
            403,
            "PERMISSION_DENIED",
            "Your account cannot verify UPI payments. Record it as CASH or ask the owner.",
            {"permission": PERM_VERIFY_UPI},
        )
    return payment_service.record_payment(db, auth, order_id, payload, idempotency_key)


@router.post("/orders/{order_id}/close", response_model=OrderOut)
def close_order(
    order_id: UUID,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_permission(PERM_CLOSE_ORDER)),
) -> OrderOut:
    return payment_service.close_order(db, auth, order_id)
