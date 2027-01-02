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
