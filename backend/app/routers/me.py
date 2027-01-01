"""Authenticated shop identity endpoint."""
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..core.db import get_db
from ..dependencies.auth import AuthContext, get_auth_context
from ..schemas.shop import MeResponse
from ..services import shop as shop_service

router = APIRouter(prefix="/me", tags=["me"])


@router.get("", response_model=MeResponse)
def get_me(
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
) -> MeResponse:
    return shop_service.get_me(db, auth)
