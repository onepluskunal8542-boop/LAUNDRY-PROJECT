"""Unauthenticated liveness/readiness endpoint."""
from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from .. import __version__
from ..core.db import check_database, get_db
from ..core.errors import ApiError
from ..schemas.common import HealthResponse

router = APIRouter(tags=["health"])


@router.get("/health", response_model=HealthResponse)
def health(db: Session = Depends(get_db)) -> HealthResponse:
    if not check_database(db):
        raise ApiError(503, "DATABASE_UNAVAILABLE", "Database connection is unavailable.")
    return HealthResponse(status="ok", database="ok", version=__version__)


@router.head("/health", status_code=status.HTTP_200_OK)
def health_head() -> None:
    return None
