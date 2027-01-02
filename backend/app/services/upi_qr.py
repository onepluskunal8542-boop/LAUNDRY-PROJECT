"""UPI payment QR generation.

The QR encodes a standard UPI intent so the customer can scan with any UPI app and pay
the shop directly. LaundryDesk never talks to a payment gateway: the owner still confirms
the payment manually after seeing it land.
"""
import io
from decimal import Decimal
from urllib.parse import quote

import qrcode
from PIL import Image
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..core.errors import ApiError
from ..dependencies.auth import AuthContext
from ..models import Shop, ShopSettings
from ..models.orders import Order

UPI_SCHEME_PREFIX = "upi://pay"


def _payload(upi_id: str, payee_name: str, amount: Decimal | None, reference: str) -> str:
    parts = [
        f"pa={quote(upi_id, safe='')}",
        f"pn={quote(payee_name, safe='')}",
        "cu=INR",
        f"tn={quote(reference, safe='')}",
    ]
    if amount is not None and amount > 0:
        parts.insert(2, f"am={amount:.2f}")
    return f"{UPI_SCHEME_PREFIX}?{'&'.join(parts)}"


def _load_order(db: Session, auth: AuthContext, order_id):
    order = db.execute(select(Order).where(Order.id == order_id, Order.shop_id == auth.shop_id)).scalar_one_or_none()
    if order is None:
        raise ApiError(404, "ORDER_NOT_FOUND", "Order not found.")
    return order


def upi_link(db: Session, auth: AuthContext, order_id) -> dict:
    """The UPI intent for this order plus where the QR image comes from.

    `source` is `uploaded` when the owner stored their own QR image (the amount is then
    not embedded in the QR), or `generated` when we build a per-order intent that carries
    the exact outstanding balance.
    """
    settings = db.get(ShopSettings, auth.shop_id)
    shop = db.get(Shop, auth.shop_id)
    _load_order(db, auth, order_id)
    if settings is None or shop is None:
        raise ApiError(404, "SHOP_NOT_FOUND", "Shop configuration is incomplete.")

    from .order import get_order

    order_out = get_order(db, auth, order_id)
    balance = Decimal(order_out.remaining_balance)
    payload = None
    if settings.upi_id:
        payload = _payload(settings.upi_id, shop.name, balance, f"Token {order_out.token_display}")

    return {
        "payload": payload,
        "shop_name": shop.name,
        "upi_id": settings.upi_id,
        "source": "uploaded" if settings.upi_qr_image else "generated",
        "amount": f"{balance:.2f}",
    }


def order_qr_image(db: Session, auth: AuthContext, order_id) -> tuple[bytes, str, str]:
    """(image bytes, mime type, source) for the order's UPI QR."""
    settings = db.get(ShopSettings, auth.shop_id)
    if settings is None:
        raise ApiError(404, "SHOP_NOT_FOUND", "Shop configuration is incomplete.")
    _load_order(db, auth, order_id)

    if settings.upi_qr_image:
        return bytes(settings.upi_qr_image), settings.upi_qr_image_mime or "image/png", "uploaded"

    link = upi_link(db, auth, order_id)
    if not link["payload"]:
        raise ApiError(409, "UPI_NOT_CONFIGURED", "Add your UPI ID or upload your QR image in Settings.")
    return render_qr_png(link["payload"]), "image/png", "generated"


def render_qr_png(payload: str) -> bytes:
    qr = qrcode.QRCode(version=None, error_correction=qrcode.constants.ERROR_CORRECT_M, box_size=10, border=2)
    qr.add_data(payload)
    qr.make(fit=True)
    image = qr.make_image(fill_color="#173F35", back_color="#FFFFFF").convert("RGB")
    buffer = io.BytesIO()
    image.save(buffer, format="PNG", optimize=True)
    return buffer.getvalue()
