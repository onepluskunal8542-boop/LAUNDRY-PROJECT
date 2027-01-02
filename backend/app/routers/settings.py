"""Shop settings endpoints (configurable branding and UPI, never hardcoded)."""
from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from ..core.db import get_db
from ..dependencies.auth import AuthContext, get_auth_context
from ..schemas.order import SettingsUpdateIn
from ..schemas.shop import MeResponse
from ..services import orders_query, shop as shop_service

router = APIRouter(tags=["settings"])


@router.get("/settings", response_model=MeResponse)
def read_settings(db: Session = Depends(get_db), auth: AuthContext = Depends(get_auth_context)) -> MeResponse:
    return shop_service.get_me(db, auth)


@router.patch("/settings", response_model=MeResponse)
def update_settings(
    payload: SettingsUpdateIn,
    request: Request,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(get_auth_context),
) -> MeResponse:
    return orders_query.update_settings(db, auth, payload)
