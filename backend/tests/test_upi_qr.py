"""Unit tests for UPI QR payload building and PNG rendering (no gateway involved)."""
from decimal import Decimal

from app.services.upi_qr import _payload, render_qr_png

PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"


def test_payload_contains_required_upi_fields():
    payload = _payload("shivaay@upi", "Shivaay Laundry & Dry Cleaners", Decimal("750.00"), "Token 00003")
    assert payload.startswith("upi://pay?")
    assert "pa=shivaay%40upi" in payload
    assert "pn=Shivaay%20Laundry%20%26%20Dry%20Cleaners" in payload
    assert "am=750.00" in payload
    assert "cu=INR" in payload
    assert "tn=Token%2000003" in payload


def test_payload_omits_amount_when_zero_or_none():
    assert "am=" not in _payload("shop@upi", "Shop", Decimal("0.00"), "Token 00001")
    assert "am=" not in _payload("shop@upi", "Shop", None, "Token 00001")


def test_payload_escapes_characters_that_break_upi_parsing():
    payload = _payload("a+b@upi", "Ram & Sons?", Decimal("10.50"), "Token 00007")
    assert "pa=a%2Bb%40upi" in payload
    assert "pn=Ram%20%26%20Sons%3F" in payload


def test_render_qr_png_returns_a_real_png():
    data = render_qr_png(_payload("shop@upi", "Shop", Decimal("99.00"), "Token 00009"))
    assert data.startswith(PNG_SIGNATURE)
    assert len(data) > 500


# --- uploaded QR images -----------------------------------------------------------------

import base64
import io

import pytest
from PIL import Image

from app.core.errors import ApiError
from app.services.upi_qr_image import MAX_STORED_BYTES, _normalise


def _png_bytes(size: int = 300, colour=(23, 63, 53)) -> bytes:
    image = Image.new("RGB", (size, size), colour)
    buffer = io.BytesIO()
    image.save(buffer, format="PNG")
    return buffer.getvalue()


def test_normalise_accepts_a_real_image_and_returns_png():
    out = _normalise(_png_bytes())
    assert out.startswith(b"\x89PNG")
    assert len(out) <= MAX_STORED_BYTES


def test_normalise_rejects_non_images():
    with pytest.raises(ApiError) as exc:
        _normalise(b"definitely not an image")
    assert exc.value.code == "INVALID_IMAGE"


def test_normalise_downscales_oversized_images():
    out = _normalise(_png_bytes(size=2000))
    reopened = Image.open(io.BytesIO(out))
    assert max(reopened.size) <= 1024


def test_base64_round_trip_matches_upload_contract():
    raw = _png_bytes()
    encoded = base64.b64encode(raw).decode()
    assert base64.b64decode(encoded, validate=True) == raw
