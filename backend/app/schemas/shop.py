"""Shop profile and settings schemas."""
from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict


class ShopOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    name: str
    slug: str
    currency: str
    timezone: str


class ShopSettingsOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    receipt_header: str
    receipt_footer: str
    upi_id: str | None
    upi_qr_storage_path: str | None
    token_max: int
    updated_at: datetime


class MeResponse(BaseModel):
    shop: ShopOut
    settings: ShopSettingsOut
    role: str
