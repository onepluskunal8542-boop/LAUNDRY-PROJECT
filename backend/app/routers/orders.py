"""Order endpoints (Phase 1: creation with atomic token allocation)."""
from uuid import UUID

from fastapi import APIRouter, Depends, Header, Request, Response, status
from sqlalchemy.orm import Session

from ..core.db import get_db
from ..core.errors import ApiError
from ..dependencies.auth import AuthContext, get_auth_context
from ..schemas.order import (
    DashboardOut,
    OrderCreateIn,
    OrderListOut,
    OrderOut,
    PaymentCreateIn,
    ReceiptOut,
    TokenPreviewOut,
)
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
    auth: AuthContext = Depends(get_auth_context),
) -> DashboardOut:
    return orders_query.dashboard(db, auth)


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
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(get_auth_context),
) -> ReceiptOut:
    """Server-built WhatsApp text and click-to-chat URL. Nothing is sent automatically."""
    return orders_query.build_receipt(db, auth, order_id)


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
    """PNG QR encoding a UPI intent for this order's outstanding balance."""
    payload, _, _ = upi_qr.upi_qr_request(db, auth, order_id)
    return Response(
        content=upi_qr.render_qr_png(payload),
        media_type="image/png",
        headers={"Cache-Control": "no-store"},
    )


@router.get("/orders/{order_id}/upi-link")
def read_upi_link(
    order_id: UUID,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(get_auth_context),
) -> dict:
    """The raw UPI intent string, so the app can offer a 'Pay with UPI app' button."""
    payload, shop_name, upi_id = upi_qr.upi_qr_request(db, auth, order_id)
    return {"payload": payload, "shop_name": shop_name, "upi_id": upi_id}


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
    return payment_service.record_payment(db, auth, order_id, payload, idempotency_key)


@router.post("/orders/{order_id}/close", response_model=OrderOut)
def close_order(
    order_id: UUID,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(get_auth_context),
) -> OrderOut:
    return payment_service.close_order(db, auth, order_id)
