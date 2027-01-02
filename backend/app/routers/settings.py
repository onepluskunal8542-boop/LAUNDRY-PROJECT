"""Shop settings endpoints (configurable branding and UPI, never hardcoded)."""
from fastapi import APIRouter, Depends, Request, Response, status
from sqlalchemy.orm import Session

from ..core.db import get_db
from ..dependencies.auth import AuthContext, get_auth_context, require_owner
from ..schemas.order import SettingsUpdateIn
from ..schemas.shop import MeResponse, UpiQrUploadIn
from ..services import orders_query, shop as shop_service, upi_qr_image

router = APIRouter(tags=["settings"])



@router.get("/settings", response_model=MeResponse)
def read_settings(db: Session = Depends(get_db), auth: AuthContext = Depends(get_auth_context)) -> MeResponse:
    return shop_service.get_me(db, auth)


@router.patch("/settings", response_model=MeResponse)
def update_settings(
    payload: SettingsUpdateIn,
    request: Request,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_owner),
) -> MeResponse:
    return orders_query.update_settings(db, auth, payload)


@router.post("/settings/upi-qr-image", response_model=MeResponse)
def upload_upi_qr_image(
    payload: UpiQrUploadIn,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_owner),
) -> MeResponse:
    """Store the owner's own UPI QR image (base64 JSON, re-encoded to PNG server-side)."""
    settings = upi_qr_image.save_image(db, auth, payload.image_base64, payload.mime)
    return shop_service.to_me(db, auth, settings)


@router.get("/settings/upi-qr-image")
def read_upi_qr_image(
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(get_auth_context),
):
    data, mime = upi_qr_image.read_image(db, auth)
    return Response(content=data, media_type=mime, headers={"Cache-Control": "no-store"})


@router.delete("/settings/upi-qr-image", status_code=status.HTTP_204_NO_CONTENT)
def delete_upi_qr_image(
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_owner),
) -> None:
    upi_qr_image.delete_image(db, auth)
