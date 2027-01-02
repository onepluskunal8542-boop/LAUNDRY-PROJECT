"""Shop profile retrieval with strict shop-level scoping."""
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..core.errors import ApiError
from ..dependencies.auth import AuthContext
from ..models import Shop, ShopSettings
from ..schemas.shop import MeResponse, ShopSettingsOut


def get_me(db: Session, auth: AuthContext) -> MeResponse:
    shop = db.get(Shop, auth.shop_id)
    settings = db.get(ShopSettings, auth.shop_id)
    if shop is None or settings is None:
        raise ApiError(404, "SHOP_NOT_FOUND", "Shop configuration is incomplete.")
    return to_me(db, auth, settings, shop=shop)


def to_me(db: Session, auth: AuthContext, settings: ShopSettings, shop: Shop | None = None) -> MeResponse:
    """Build the /me payload, exposing only whether an uploaded QR exists (never the bytes)."""
    shop = shop or db.get(Shop, auth.shop_id)
    if shop is None:
        raise ApiError(404, "SHOP_NOT_FOUND", "Shop configuration is incomplete.")
    settings_out = ShopSettingsOut.model_validate(settings)
    settings_out.has_upi_qr_image = bool(settings.upi_qr_image)
    return MeResponse(
        shop=shop,
        settings=settings_out,
        role=auth.role,
        display_name=auth.display_name,
        permissions=dict(auth.permissions),
    )


def get_shop_by_id(db: Session, shop_id) -> Shop | None:
    return db.execute(select(Shop).where(Shop.id == shop_id)).scalar_one_or_none()
