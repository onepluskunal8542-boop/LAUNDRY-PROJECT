"""Authenticated identity endpoint — works for developer, owner and employee."""
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..core.db import get_db
from ..dependencies.auth import AuthContext, get_identity
from ..schemas.shop import MeResponse
from ..services import shop as shop_service

router = APIRouter(prefix="/me", tags=["me"])


@router.get("", response_model=MeResponse)
def get_me(
    auth: AuthContext = Depends(get_identity),
    db: Session = Depends(get_db),
) -> MeResponse:
    """Tells the app who it is talking to: role, permissions, shop and settings."""
    if auth.role == "developer":
        return MeResponse(
            shop=None,
            settings=None,
            role="developer",
            display_name=auth.display_name,
            permissions={},
        )
    return shop_service.get_me(db, auth)
