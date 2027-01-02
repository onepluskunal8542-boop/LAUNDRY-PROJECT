"""Payments and order closure.

Money is never trusted from the client for balances: the outstanding amount is always
recomputed from persisted payment rows. Payments are append-only — there is no update or
delete path — and every write carries an idempotency key so a retried request cannot
double-charge the customer.
"""
from datetime import datetime, timezone
from decimal import Decimal
from uuid import UUID

from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..core.errors import ApiError
from ..core.logging import get_logger
from ..dependencies.auth import AuthContext
from ..models.orders import Order, Payment
from ..schemas.order import OrderOut, PaymentCreateIn
from .activity import log_activity
from .order import get_order

logger = get_logger(__name__)


def _lock_order(db: Session, auth: AuthContext, order_id: UUID) -> Order:
    """Lock the order row so concurrent payment/closure requests serialise."""
    order = db.execute(
        select(Order).where(Order.id == order_id, Order.shop_id == auth.shop_id).with_for_update()
    ).scalar_one_or_none()
    if order is None:
        raise ApiError(404, "ORDER_NOT_FOUND", "Order not found.")
    return order


def _received_total(db: Session, order_id: UUID) -> Decimal:
    return db.execute(
        text("SELECT COALESCE(SUM(amount), 0)::numeric(12,2) FROM payments WHERE order_id = :oid"),
        {"oid": str(order_id)},
    ).scalar_one()


def record_payment(
    db: Session,
    auth: AuthContext,
    order_id: UUID,
    payload: PaymentCreateIn,
    idempotency_key: str,
) -> OrderOut:
    key = idempotency_key.strip()
    if not (8 <= len(key) <= 128):
        raise ApiError(422, "INVALID_IDEMPOTENCY_KEY", "Idempotency-Key must be 8-128 characters.")

    replay = db.execute(
        select(Payment.order_id).where(Payment.shop_id == auth.shop_id, Payment.idempotency_key == key)
    ).scalar_one_or_none()
    if replay is not None:
        logger.info("payment_idempotent_replay", extra={"order_id": str(replay)})
        return get_order(db, auth, replay)

    try:
        order = _lock_order(db, auth, order_id)
        if order.status == "CLOSED":
            raise ApiError(409, "ORDER_CLOSED", "This order is already closed. No further payments can be recorded.")

        received = _received_total(db, order.id)
        remaining = (order.estimated_total - received).quantize(Decimal("0.01"))
        if payload.amount > remaining:
            raise ApiError(
                422,
                "PAYMENT_EXCEEDS_BALANCE",
                f"Payment is more than the outstanding balance of ₹{remaining:,.2f}.",
                {"remaining_balance": str(remaining)},
            )

        db.add(
            Payment(
                shop_id=auth.shop_id,
                order_id=order.id,
                amount=payload.amount,
                method=payload.method,
                note=(payload.note.strip() or None) if payload.note else None,
                idempotency_key=key,
                recorded_by=auth.user_id,
                confirmed_by=auth.user_id,
                payment_status="PAID",
                transaction_reference=(payload.transaction_reference or "").strip() or None,
            )
        )
        log_activity(
            db,
            auth,
            "payment.recorded",
            entity_type="order",
            entity_id=order.id,
            meta={"amount": str(payload.amount), "method": payload.method},
        )
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        replay = db.execute(
            select(Payment.order_id).where(Payment.shop_id == auth.shop_id, Payment.idempotency_key == key)
        ).scalar_one_or_none()
        if replay is not None:
            return get_order(db, auth, replay)
        raise ApiError(409, "PAYMENT_CONFLICT", "This payment was already recorded.") from exc
    except ApiError:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise

    logger.info("payment_recorded", extra={"order_id": str(order_id), "method": payload.method})
    return get_order(db, auth, order_id)


def close_order(db: Session, auth: AuthContext, order_id: UUID) -> OrderOut:
    try:
        order = _lock_order(db, auth, order_id)
        if order.status == "CLOSED":
            # Idempotent: closing twice returns the same closed order.
            db.rollback()
            return get_order(db, auth, order_id)

        received = _received_total(db, order.id)
        remaining = (order.estimated_total - received).quantize(Decimal("0.01"))
        if remaining != Decimal("0.00"):
            raise ApiError(
                409,
                "BALANCE_OUTSTANDING",
                f"₹{remaining:,.2f} is still outstanding. Collect the balance before closing the order.",
                {"remaining_balance": str(remaining)},
            )

        order.status = "CLOSED"
        order.closed_at = datetime.now(timezone.utc)
        log_activity(db, auth, "order.closed", entity_type="order", entity_id=order.id)
        order.closed_by = auth.user_id
        db.commit()
    except ApiError:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise

    logger.info("order_closed", extra={"order_id": str(order_id)})
    return get_order(db, auth, order_id)
