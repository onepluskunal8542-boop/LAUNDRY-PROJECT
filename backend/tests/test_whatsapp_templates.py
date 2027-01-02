"""Golden-text tests for the two WhatsApp templates (Parts 11 and 12).

These assert the exact behaviour the shop depends on:
* the Advance line disappears completely when the advance is ₹0,
* the collection date is never invented,
* Template B carries the cumulative amount and combined methods and mentions nothing pending.
"""
from datetime import date, datetime
from decimal import Decimal
from zoneinfo import ZoneInfo

from app.services import whatsapp
from app.services.whatsapp import TemplateContext

BASE = dict(
    business_name="Shivaay Laundry & Dry Cleaners",
    business_contact="+91 98765 43210",
    customer_name="Ravi Kumar",
    token_number=12,
    order_date=datetime(2027, 1, 2, 9, 30, tzinfo=ZoneInfo("Asia/Kolkata")),
    collection_date=date(2027, 1, 4),
    items=[("Shirt", 3), ("Blanket", 1)],
    total_amount=Decimal("800.00"),
    advance_amount=Decimal("300.00"),
    outstanding_amount=Decimal("500.00"),
    payments=[(Decimal("300.00"), "CASH")],
    order_status="OPEN",
)


def context(**overrides) -> TemplateContext:
    return TemplateContext(**{**BASE, **overrides})


def test_format_money_uses_indian_grouping():
    assert whatsapp.format_money(Decimal("300.00")) == "₹300"
    assert whatsapp.format_money(Decimal("1250.50")) == "₹1,250.50"
    assert whatsapp.format_money(Decimal("1250000")) == "₹12,50,000"
    assert whatsapp.format_money(Decimal("0.00")) == "₹0"


def test_format_day_uses_business_timezone():
    # 2027-01-02 20:00 UTC is already 2027-01-03 in Asia/Kolkata.
    late = datetime(2027, 1, 2, 20, 0, tzinfo=ZoneInfo("UTC"))
    assert whatsapp.format_day(late) == "03 Jan 2027"
    assert whatsapp.format_day(date(2027, 1, 4)) == "04 Jan 2027"
    assert whatsapp.format_day(None) is None


def test_template_a_full_text_with_advance():
    message = whatsapp.render("order", context())
    assert message.startswith("Hello Ravi Kumar! 👋")
    assert "Thank you for choosing *Shivaay Laundry & Dry Cleaners*." in message
    assert "*Token Number:* #00012" in message
    assert "*Order Date:* 02 Jan 2027" in message
    assert "*Order Details:*\n• 3 × Shirt\n• 1 × Blanket" in message
    assert "*Total Order Amount:* ₹800" in message
    assert "*Advance Received:* ₹300" in message
    assert "*Balance Due:* ₹500" in message
    assert "📅 *Collection Date:* 04 Jan 2027" in message
    assert message.rstrip().endswith("+91 98765 43210")
    # No conditional or programming syntax ever reaches the customer.
    assert "{{" not in message and "}}" not in message


def test_template_a_drops_advance_line_completely_when_zero():
    message = whatsapp.render(
        "order",
        context(advance_amount=Decimal("0.00"), payments=[], outstanding_amount=Decimal("800.00")),
    )
    assert "Advance" not in message
    assert "₹0" not in message
    # The blank line that would have followed the advance must be gone too.
    assert "\n\n\n" not in message
    assert "*Balance Due:* ₹800" in message


def test_template_a_omits_missing_collection_date():
    message = whatsapp.render("order", context(collection_date=None))
    assert "Collection Date:" not in message
    assert whatsapp.FALLBACK_COLLECTION_LINE in message


def test_template_b_uses_cumulative_total_and_combined_methods():
    message = whatsapp.render(
        "delivery",
        context(
            order_status="CLOSED",
            advance_amount=Decimal("300.00"),
            outstanding_amount=Decimal("0.00"),
            payments=[
                (Decimal("300.00"), "CASH"),
                (Decimal("200.00"), "UPI"),
                (Decimal("300.00"), "CASH"),
            ],
        ),
    )
    assert message.startswith("Hello Ravi Kumar! 👋")
    assert "successfully delivered" in message
    assert "*Token Number:* #00012" in message
    assert "*Order Status:* DELIVERED" in message
    assert "We confirm that your payment of *₹800* has been successfully received." in message
    assert "*Payment Method:* CASH + UPI" in message
    assert "*Payment Status:* PAID" in message
    assert message.rstrip().endswith("+91 98765 43210")
    # Nothing pending, nothing about advances, no fabricated detail.
    for forbidden in ("Advance", "Balance", "Outstanding", "Pending", "Due"):
        assert forbidden not in message


def test_template_b_single_method():
    message = whatsapp.render(
        "delivery",
        context(payments=[(Decimal("500.00"), "UPI"), (Decimal("300.00"), "UPI")]),
    )
    assert "*Payment Method:* UPI" in message
    assert "We confirm that your payment of *₹800*" in message


def test_contact_line_disappears_when_unset():
    message = whatsapp.render("order", context(business_contact=None, )).rstrip()
    assert message.endswith("*Shivaay Laundry & Dry Cleaners*")


def test_unknown_template_is_rejected():
    try:
        whatsapp.render("promo", context())  # type: ignore[arg-type]
    except ValueError as exc:
        assert "Unknown WhatsApp template" in str(exc)
    else:  # pragma: no cover
        raise AssertionError("unknown template should raise")
