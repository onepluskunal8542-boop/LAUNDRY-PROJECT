"""WhatsApp message templates, rendered on the server and sent by the shopkeeper's own phone.

Exactly two templates exist:

* ``order``    – Template A, the new-order receipt.
* ``delivery`` – Template B, the delivered + payment confirmation.

The rules that force this to live on the server (they are asserted in
``tests/test_whatsapp_templates.py``):

1. The **Advance Received** line is removed *completely* when the advance is ₹0 —
   no ``₹0``, no blank line, no leftover conditional text.
2. The collection date is always the date stored on the order. When it is missing the
   date line is replaced by a request to contact the store — a date is never invented.
3. Template B shows the cumulative amount actually received and the combined methods
   (``CASH + UPI``). It never mentions advance, balance, or anything still pending.
4. Nothing is sent by the API. We only return text plus a ``wa.me`` click-to-chat URL;
   "sent" is recorded only when the shopkeeper confirms it manually.

All money formats use Indian digit grouping without decimals for whole rupees.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, datetime
from decimal import Decimal
from typing import Iterable, Literal
from zoneinfo import ZoneInfo

TemplateName = Literal["order", "delivery"]

FALLBACK_COLLECTION_LINE = "Please contact our store for your expected collection date."


@dataclass(frozen=True)
class TemplateContext:
    """Everything a template may print. No field is guessed at render time."""

    business_name: str
    business_contact: str | None
    customer_name: str
    token_number: int
    order_date: date | None
    collection_date: date | None
    items: list[tuple[str, int]] = field(default_factory=list)
    total_amount: Decimal = Decimal("0.00")
    advance_amount: Decimal = Decimal("0.00")
    outstanding_amount: Decimal = Decimal("0.00")
    payments: list[tuple[Decimal, str]] = field(default_factory=list)
    order_status: str = "OPEN"


def format_money(amount: Decimal | float | int | str) -> str:
    """₹1,250 for whole rupees, ₹1,250.50 otherwise, with Indian digit grouping."""
    value = Decimal(str(amount)).quantize(Decimal("0.01"))
    whole, _, fraction = f"{value:.2f}".partition(".")
    text = _indian_group(whole)
    if fraction != "00":
        text = f"{text}.{fraction}"
    return f"₹{text}"


def _indian_group(digits: str) -> str:
    """Turn 1250000 into 12,50,000 (Indian lakh grouping). Input is whole digits only."""
    negative = digits.startswith("-")
    digits = digits.lstrip("-")
    if len(digits) > 3:
        head, tail = digits[:-3], digits[-3:]
        groups: list[str] = []
        while len(head) > 2:
            groups.insert(0, head[-2:])
            head = head[:-2]
        if head:
            groups.insert(0, head)
        digits = ",".join(groups + [tail])
    return f"-{digits}" if negative else digits


def format_day(value: date | datetime | None, tz: str = "Asia/Kolkata") -> str | None:
    """'02 Jan 2027'. Datetimes are converted to the business timezone first."""
    if value is None:
        return None
    if isinstance(value, datetime):
        if value.tzinfo is None:
            value = value.replace(tzinfo=ZoneInfo("UTC"))
        value = value.astimezone(ZoneInfo(tz))
    return value.strftime("%d %b %Y")


def format_items(items: Iterable[tuple[str, int]]) -> str:
    lines = [f"• {quantity} × {name}" for name, quantity in items]
    return "\n".join(lines) if lines else "• —"


def format_methods(payments: Iterable[tuple[Decimal, str]]) -> str:
    """Combined description in the order the payments were recorded: ``CASH + UPI``."""
    seen: list[str] = []
    for _amount, method in payments:
        key = (method or "").strip().upper()
        if key and key not in seen:
            seen.append(key)
    return " + ".join(seen) if seen else "—"


def _contact_line(context: TemplateContext) -> list[str]:
    contact = (context.business_contact or "").strip()
    return [contact] if contact else []


def render_order_receipt(context: TemplateContext) -> str:
    """Template A — new order receipt."""
    order_day = format_day(context.order_date) or format_day(datetime.now())
    lines = [
        f"Hello {context.customer_name}! 👋",
        "",
        f"Thank you for choosing *{context.business_name}*.",
        "",
        "Your laundry order has been successfully registered.",
        "",
        "🧾 *ORDER RECEIPT*",
        "",
        f"*Token Number:* #{context.token_number:05d}",
        f"*Customer Name:* {context.customer_name}",
        f"*Order Date:* {order_day}",
        "",
        "*Order Details:*",
        format_items(context.items),
        "",
        f"*Total Order Amount:* {format_money(context.total_amount)}",
        "",
    ]

    # Conditional advance line: only when money was actually taken up front.
    if context.advance_amount > Decimal("0.00"):
        lines.append(f"*Advance Received:* {format_money(context.advance_amount)}")
        lines.append("")

    lines.append(f"*Balance Due:* {format_money(context.outstanding_amount)}")
    lines.append("")
    lines.append("📌 Kindly keep your token number safe for order identification and collection.")
    lines.append("")

    collection_day = format_day(context.collection_date)
    if collection_day:
        lines.append(f"📅 *Collection Date:* {collection_day}")
        lines.append("")
        lines.append("We kindly request you to visit our store on the scheduled collection date to collect your order.")
    else:
        lines.append(FALLBACK_COLLECTION_LINE)
    lines.append("")
    lines.append("Thank you for your trust!")
    lines.append("")
    lines.append("Warm regards,")
    lines.append(f"*{context.business_name}*")
    lines.extend(_contact_line(context))
    return "\n".join(lines).rstrip()


def render_delivery_confirmation(context: TemplateContext) -> str:
    """Template B — delivered + payment confirmation (cumulative amount, combined methods)."""
    total_paid = sum((amount for amount, _method in context.payments), Decimal("0.00"))
    lines = [
        f"Hello {context.customer_name}! 👋",
        "",
        "We're pleased to inform you that your laundry order has been successfully delivered.",
        "",
        "✅ *ORDER DELIVERY CONFIRMATION*",
        "",
        f"*Token Number:* #{context.token_number:05d}",
        f"*Customer Name:* {context.customer_name}",
        "*Order Status:* DELIVERED",
        "",
        "💳 *PAYMENT CONFIRMATION*",
        "",
        f"We confirm that your payment of *{format_money(total_paid)}* has been successfully received.",
        "",
        f"*Payment Method:* {format_methods(context.payments)}",
        "*Payment Status:* PAID",
        "",
        f"Thank you for choosing *{context.business_name}*. We truly appreciate your trust and look forward "
        "to serving you again!",
        "",
        "Warm regards,",
        f"*{context.business_name}*",
    ]
    lines.extend(_contact_line(context))
    return "\n".join(lines).rstrip()


RENDERERS = {
    "order": render_order_receipt,
    "delivery": render_delivery_confirmation,
}


def render(template: TemplateName, context: TemplateContext) -> str:
    try:
        renderer = RENDERERS[template]
    except KeyError as exc:  # pragma: no cover - routed by the API with a Literal
        raise ValueError(f"Unknown WhatsApp template: {template}") from exc
    return renderer(context)
