"""Shop profile retrieval with strict shop-level scoping."""
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..core.errors import ApiError
from ..dependencies.auth import AuthContext
from ..models import Shop, ShopSettings
from ..schemas.shop import MeResponse


def get_me(db: Session, auth: AuthContext) -> MeResponse:
    shop = db.get(Shop, auth.shop_id)
    settings = db.get(ShopSettings, auth.shop_id)
    if shop is None or settings is None:
        raise ApiError(404, "SHOP_NOT_FOUND", "Shop configuration is incomplete.")
    return MeResponse(shop=shop, settings=settings, role=auth.role)


def get_shop_by_id(db: Session, shop_id) -> Shop | None:
    return db.execute(select(Shop).where(Shop.id == shop_id)).scalar_one_or_none()
