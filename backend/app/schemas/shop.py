"""Shop profile and settings schemas."""
from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class ShopOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    name: str
    slug: str
    currency: str
    timezone: str
    business_contact: str | None = None


class ShopSettingsOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    receipt_header: str
    receipt_footer: str
    upi_id: str | None
    upi_qr_storage_path: str | None
    token_max: int
    updated_at: datetime
    has_upi_qr_image: bool = False


class UpiQrUploadIn(BaseModel):
    """Base64 image so the API stays JSON-only (no multipart dependency)."""

    image_base64: str = Field(min_length=32, max_length=1_400_000)
    mime: str = Field(default="image/png", max_length=40)


class MeResponse(BaseModel):
    """Session payload. `shop`/`settings` are null for a developer account."""

    shop: ShopOut | None = None
    settings: ShopSettingsOut | None = None
    role: str
    display_name: str | None = None
    permissions: dict[str, bool] = Field(default_factory=dict)
