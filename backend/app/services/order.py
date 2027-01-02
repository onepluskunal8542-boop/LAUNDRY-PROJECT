"""Order creation and retrieval.

Token allocation, order, items and the optional advance payment are written inside a
single database transaction. The token comes from `allocate_order_token()`, which locks
the per-shop counter row, so two concurrent submits can never receive the same token and
a failed insert rolls the counter back.
"""
import re
from decimal import Decimal
from uuid import UUID

from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..core.errors import ApiError
from ..core.logging import get_logger
from ..dependencies.auth import AuthContext
from ..models.orders import Customer, Order, OrderItem, Payment, ShopTokenCounter
from .activity import log_activity
from ..schemas.order import (
    CustomerOut,
    OrderCreateIn,
    OrderItemOut,
    OrderOut,
    PaymentOut,
    TokenPreviewOut,
)

logger = get_logger(__name__)

E164_PATTERN = re.compile(r"^\+[1-9][0-9]{7,14}$")
DEFAULT_COUNTRY_PREFIX = "91"  # India; shop-level configuration arrives in Phase 5.


def normalize_phone(raw: str) -> tuple[str, str]:
    """Return (E.164, human display).

    v1 is India-only, so a bare local number must be exactly 10 digits and is
    prefixed with +91. An explicit international number ("+<country><number>") is
    accepted as given. Anything else is rejected rather than guessed — a wrong
    country code would send the WhatsApp receipt to a stranger.
    """
    cleaned = re.sub(r"[^\d+]", "", raw.strip())
    if cleaned.startswith("+"):
        candidate = cleaned
    else:
        digits = cleaned.lstrip("0")
        if len(digits) == 10:
            candidate = f"+{DEFAULT_COUNTRY_PREFIX}{digits}"
        elif len(digits) == 12 and digits.startswith(DEFAULT_COUNTRY_PREFIX):
            candidate = f"+{digits}"
        else:
            raise ApiError(
                422,
                "INVALID_PHONE",
                "Enter a 10-digit mobile number, or the full number with country code starting with +.",
            )
    if not E164_PATTERN.match(candidate):
        raise ApiError(422, "INVALID_PHONE", "Enter a 10-digit mobile number, for example 9876543210.")
    digits = candidate[1:]
    display = f"+{digits[:2]} {digits[2:7]} {digits[7:]}" if digits.startswith(DEFAULT_COUNTRY_PREFIX) and len(digits) == 12 else candidate
    return candidate, display


def token_display(token_number: int) -> str:
    return f"{token_number:05d}"


def preview_next_token(db: Session, auth: AuthContext) -> TokenPreviewOut:
    """Read-only estimate for the UI. Never reserves or consumes a token."""
    counter = db.get(ShopTokenCounter, auth.shop_id)
    last = counter.last_token if counter is not None else 0
    row = db.execute(
        text("SELECT token_max FROM shop_settings WHERE shop_id = :shop_id"),
        {"shop_id": str(auth.shop_id)},
    ).scalar_one_or_none()
    token_max = int(row) if row is not None else 99999
    nxt = last + 1
    if nxt > token_max:
        raise ApiError(409, "TOKEN_LIMIT_REACHED", "Token numbers have reached the configured maximum.")
    return TokenPreviewOut(next_token=nxt, token_display=token_display(nxt), token_max=token_max)


def _upsert_customer(db: Session, auth: AuthContext, payload: OrderCreateIn) -> Customer:
    phone_e164, phone_display = normalize_phone(payload.customer.phone)
    row = db.execute(
        text(
            """
            INSERT INTO customers (shop_id, full_name, phone_e164, phone_display, notes)
            VALUES (:shop_id, :full_name, :phone_e164, :phone_display, :notes)
            ON CONFLICT (shop_id, phone_e164)
            DO UPDATE SET full_name = EXCLUDED.full_name,
                          phone_display = EXCLUDED.phone_display
            RETURNING id
            """
        ),
        {
            "shop_id": str(auth.shop_id),
            "full_name": payload.customer.full_name,
            "phone_e164": phone_e164,
            "phone_display": phone_display,
            "notes": payload.customer.notes,
        },
    ).scalar_one()
    return db.get(Customer, row)


def _allocate_token(db: Session, auth: AuthContext) -> int:
    return int(db.execute(text("SELECT allocate_order_token(:shop_id)"), {"shop_id": str(auth.shop_id)}).scalar_one())


def create_order(
    db: Session,
    auth: AuthContext,
    payload: OrderCreateIn,
    idempotency_key: str | None,
) -> OrderOut:
    if idempotency_key is not None:
        existing = db.execute(
            select(Order.id).where(Order.shop_id == auth.shop_id, Order.idempotency_key == idempotency_key)
        ).scalar_one_or_none()
        if existing is not None:
            logger.info("order_create_idempotent_replay", extra={"order_id": str(existing)})
            return get_order(db, auth, existing)

    try:
        customer = _upsert_customer(db, auth, payload)
        token_number = _allocate_token(db, auth)

        order = Order(
            shop_id=auth.shop_id,
            token_number=token_number,
            customer_id=customer.id,
            estimated_total=payload.estimated_total,
            expected_delivery_date=payload.expected_delivery_date,
            notes=payload.notes,
            created_by=auth.user_id,
            idempotency_key=idempotency_key,
        )
        db.add(order)
        db.flush()

        for index, item in enumerate(payload.items):
            db.add(
                OrderItem(
                    shop_id=auth.shop_id,
                    order_id=order.id,
                    item_name=item.item_name,
                    quantity=item.quantity,
                    sort_order=index,
                )
            )

        if payload.advance_amount > Decimal("0.00"):
            db.add(
                Payment(
                    shop_id=auth.shop_id,
                    order_id=order.id,
                    amount=payload.advance_amount,
                    method=payload.advance_method,
                    idempotency_key=f"advance:{order.id}",
                    recorded_by=auth.user_id,
                )
            )

        log_activity(
            db,
            auth,
            "order.created",
            entity_type="order",
            entity_id=order.id,
            meta={"token": order.token_number, "total": str(order.estimated_total)},
        )
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        if idempotency_key is not None:
            existing = db.execute(
                select(Order.id).where(Order.shop_id == auth.shop_id, Order.idempotency_key == idempotency_key)
            ).scalar_one_or_none()
            if existing is not None:
                return get_order(db, auth, existing)
        logger.warning("order_create_integrity_error", extra={"reason": str(exc.orig)[:200]})
        raise ApiError(409, "ORDER_CONFLICT", "This order could not be saved because it already exists.") from exc
    except Exception:
        db.rollback()
        raise

    logger.info("order_created", extra={"order_id": str(order.id), "token_number": token_number})
    return get_order(db, auth, order.id)


def get_order(db: Session, auth: AuthContext, order_id: UUID) -> OrderOut:
    order = db.get(Order, order_id)
    if order is None or order.shop_id != auth.shop_id:
        raise ApiError(404, "ORDER_NOT_FOUND", "Order not found.")

    customer = db.get(Customer, order.customer_id)
    items = (
        db.execute(select(OrderItem).where(OrderItem.order_id == order.id).order_by(OrderItem.sort_order))
        .scalars()
        .all()
    )
    payments = (
        db.execute(select(Payment).where(Payment.order_id == order.id).order_by(Payment.created_at))
        .scalars()
        .all()
    )

    total_received = sum((p.amount for p in payments), Decimal("0.00"))
    balance = (order.estimated_total - total_received).quantize(Decimal("0.01"))

    return OrderOut(
        id=order.id,
        token_number=order.token_number,
        token_display=token_display(order.token_number),
        status=order.status,
        estimated_total=order.estimated_total,
        total_received=total_received,
        remaining_balance=balance,
        received_at=order.received_at,
        expected_delivery_date=order.expected_delivery_date,
        closed_at=order.closed_at,
        receipt_sent_at=order.receipt_sent_at,
        notes=order.notes,
        customer=CustomerOut.model_validate(customer),
        items=[OrderItemOut.model_validate(i) for i in items],
        payments=[PaymentOut.model_validate(p) for p in payments],
    )
