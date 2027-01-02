"""Request/response schemas for customers, orders, items and payments."""
from datetime import date, datetime
from decimal import Decimal
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

Money = Annotated[Decimal, Field(max_digits=12, decimal_places=2)]


class CustomerIn(BaseModel):
    full_name: str = Field(min_length=1, max_length=120)
    phone: str = Field(min_length=6, max_length=20)
    notes: str | None = Field(default=None, max_length=500)

    @field_validator("full_name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        cleaned = " ".join(value.split())
        if not cleaned:
            raise ValueError("Customer name is required.")
        return cleaned


class OrderItemIn(BaseModel):
    item_name: str = Field(min_length=1, max_length=80)
    quantity: int = Field(ge=1, le=999)

    @field_validator("item_name")
    @classmethod
    def clean_item(cls, value: str) -> str:
        cleaned = " ".join(value.split())
        if not cleaned:
            raise ValueError("Item name is required.")
        return cleaned


class OrderCreateIn(BaseModel):
    customer: CustomerIn
    items: list[OrderItemIn] = Field(min_length=1, max_length=60)
    estimated_total: Money
    advance_amount: Money = Decimal("0.00")
    advance_method: Literal["CASH", "UPI"] = "CASH"
    expected_delivery_date: date
    notes: str | None = Field(default=None, max_length=500)

    @field_validator("estimated_total")
    @classmethod
    def total_positive(cls, value: Decimal) -> Decimal:
        if value <= 0:
            raise ValueError("Total amount must be greater than zero.")
        return value

    @field_validator("advance_amount")
    @classmethod
    def advance_not_negative(cls, value: Decimal) -> Decimal:
        if value < 0:
            raise ValueError("Advance cannot be negative.")
        return value

    @model_validator(mode="after")
    def advance_within_total(self):
        if self.advance_amount > self.estimated_total:
            raise ValueError("Advance cannot be greater than the total amount.")
        return self

    @model_validator(mode="after")
    def items_unique(self):
        seen: set[str] = set()
        for item in self.items:
            key = item.item_name.casefold()
            if key in seen:
                raise ValueError(f"'{item.item_name}' is listed twice. Combine it into one quantity.")
            seen.add(key)
        return self


class CustomerOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    full_name: str
    phone_e164: str
    phone_display: str | None


class OrderItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    item_name: str
    quantity: int
    sort_order: int


class PaymentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    amount: Decimal
    method: str
    note: str | None = None
    payment_status: str | None = None
    confirmed_by: UUID | None = None
    transaction_reference: str | None = None
    created_at: datetime


class OrderOut(BaseModel):
    id: UUID
    token_number: int
    token_display: str
    status: str
    estimated_total: Decimal
    total_received: Decimal
    remaining_balance: Decimal
    received_at: datetime
    expected_delivery_date: date
    closed_at: datetime | None
    closed_by: UUID | None = None
    receipt_sent_at: datetime | None
    notes: str | None
    customer: CustomerOut
    items: list[OrderItemOut]
    payments: list[PaymentOut]


class TokenPreviewOut(BaseModel):
    next_token: int
    token_display: str
    token_max: int


class PaymentCreateIn(BaseModel):
    amount: Money
    method: Literal["CASH", "UPI"]
    note: str | None = Field(default=None, max_length=200)
    transaction_reference: str | None = Field(default=None, max_length=60)

    @field_validator("amount")
    @classmethod
    def amount_positive(cls, value: Decimal) -> Decimal:
        if value <= 0:
            raise ValueError("Payment amount must be greater than zero.")
        return value


class OrderListItem(BaseModel):
    id: UUID
    token_number: int
    token_display: str
    status: str
    customer_name: str
    customer_phone: str
    estimated_total: Decimal
    total_received: Decimal
    remaining_balance: Decimal
    received_at: datetime
    expected_delivery_date: date


class OrderListOut(BaseModel):
    items: list[OrderListItem]
    total: int


class ReceiptOut(BaseModel):
    order_id: UUID
    token_display: str
    message: str
    wa_url: str
    phone_e164: str
    template: Literal["order", "delivery"] = "order"


class DashboardOut(BaseModel):
    open_orders: int
    closed_orders: int
    outstanding_balance: Decimal
    collected_today: Decimal
    orders_today: int
    recent_orders: list[OrderListItem]


class SettingsUpdateIn(BaseModel):
    shop_name: str | None = Field(default=None, min_length=1, max_length=120)
    business_contact: str | None = Field(default=None, max_length=160)
    receipt_header: str | None = Field(default=None, min_length=1, max_length=200)
    receipt_footer: str | None = Field(default=None, min_length=1, max_length=300)
    upi_id: str | None = Field(default=None, max_length=120)

    @model_validator(mode="after")
    def at_least_one_field(self):
        if all(v is None for v in (self.shop_name, self.receipt_header, self.receipt_footer, self.upi_id)):
            raise ValueError("Provide at least one setting to update.")
        return self
