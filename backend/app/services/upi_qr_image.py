"""Owner-uploaded UPI QR images.

Many shopkeepers already have a printed/app QR (GPay, PhonePe, bank sticker) that is not
derivable from a UPI ID. We accept the image, verify it really is an image, re-encode it to
a small PNG and keep it in Postgres — no storage bucket, no extra service, no extra cost.
"""
import base64
import binascii
import io
import logging
from datetime import datetime, timezone

from PIL import Image, UnidentifiedImageError
from sqlalchemy.orm import Session

from ..core.errors import ApiError
from ..dependencies.auth import AuthContext
from ..models import ShopSettings

logger = logging.getLogger(__name__)

MAX_UPLOAD_BYTES = 700_000        # what we accept from the client
MAX_STORED_BYTES = 262_144        # matches the DB CHECK constraint (256 KB)
MAX_DIMENSION = 1024
ALLOWED_MIME = {"image/png", "image/jpeg", "image/jpg", "image/webp"}


def _load_settings(db: Session, auth: AuthContext) -> ShopSettings:
    settings = db.get(ShopSettings, auth.shop_id)
    if settings is None:
        raise ApiError(404, "SHOP_NOT_FOUND", "Shop configuration is incomplete.")
    return settings


def _normalise(raw: bytes) -> bytes:
    """Verify the bytes are an image and re-encode to a compact PNG."""
    try:
        image = Image.open(io.BytesIO(raw))
        image.load()
    except (UnidentifiedImageError, OSError):
        raise ApiError(400, "INVALID_IMAGE", "That file is not a readable image.") from None

    image = image.convert("RGBA")
    if max(image.size) > MAX_DIMENSION:
        ratio = MAX_DIMENSION / max(image.size)
        image = image.resize((max(1, int(image.width * ratio)), max(1, int(image.height * ratio))))

    buffer = io.BytesIO()
    image.save(buffer, format="PNG", optimize=True)
    data = buffer.getvalue()
    if len(data) > MAX_STORED_BYTES:
        # Last resort: shrink until it fits, the QR stays scannable well below 1024px.
        for size in (768, 640, 512, 384):
            resized = image.resize((size, size)) if image.width == image.height else image
            buffer = io.BytesIO()
            resized.save(buffer, format="PNG", optimize=True)
            data = buffer.getvalue()
            if len(data) <= MAX_STORED_BYTES:
                break
    if len(data) > MAX_STORED_BYTES:
        raise ApiError(400, "IMAGE_TOO_LARGE", "That image is too large. Please choose a smaller screenshot.")
    return data


def save_image(db: Session, auth: AuthContext, image_base64: str, mime: str) -> ShopSettings:
    mime = (mime or "image/png").lower().strip()
    if mime not in ALLOWED_MIME:
        raise ApiError(400, "UNSUPPORTED_IMAGE_TYPE", "Upload a PNG or JPEG image of your QR code.")

    payload = image_base64.split(",", 1)[1] if image_base64.startswith("data:") else image_base64
    try:
        raw = base64.b64decode(payload, validate=True)
    except (binascii.Error, ValueError):
        raise ApiError(400, "INVALID_IMAGE", "That image could not be read. Please try another one.") from None
    if len(raw) > MAX_UPLOAD_BYTES:
        raise ApiError(400, "IMAGE_TOO_LARGE", "That image is too large (max 700 KB).")

    png = _normalise(raw)
    settings = _load_settings(db, auth)
    settings.upi_qr_image = png
    settings.upi_qr_image_mime = "image/png"
    settings.upi_qr_image_updated_at = datetime.now(timezone.utc)
    db.commit()
    logger.info("upi_qr_image_saved", extra={"shop_id": str(auth.shop_id), "bytes": len(png)})
    return settings


def read_image(db: Session, auth: AuthContext) -> tuple[bytes, str]:
    settings = _load_settings(db, auth)
    if not settings.upi_qr_image:
        raise ApiError(404, "UPI_QR_IMAGE_NOT_FOUND", "No uploaded UPI QR image for this shop.")
    return bytes(settings.upi_qr_image), settings.upi_qr_image_mime or "image/png"


def delete_image(db: Session, auth: AuthContext) -> None:
    settings = _load_settings(db, auth)
    settings.upi_qr_image = None
    settings.upi_qr_image_mime = None
    settings.upi_qr_image_updated_at = None
    db.commit()
    logger.info("upi_qr_image_deleted", extra={"shop_id": str(auth.shop_id)})
