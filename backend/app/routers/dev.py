"""Developer (platform administrator) endpoints.

Every route here requires a row in `platform_admins`. Shop owners and employees get a flat
403 — the surface is invisible to them, and no client-supplied role can unlock it.
"""
from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..core.db import get_db
from ..core.errors import ApiError
from ..dependencies.auth import AuthContext, require_platform_admin
from ..services import accounts, developer
from ..services.activity import log_platform_action

router = APIRouter(prefix="/dev", tags=["developer"], dependencies=[Depends(require_platform_admin)])


class AccountCreateIn(BaseModel):
    email: str = Field(min_length=5, max_length=200)
    password: str = Field(min_length=8, max_length=72)
    role: str = Field(pattern="^(developer|owner|employee)$")
    shop_id: UUID | None = None
    display_name: str | None = Field(default=None, max_length=80)
    permissions: dict[str, bool] | None = None


class AccountUpdateIn(BaseModel):
    status: str | None = Field(default=None, pattern="^(active|suspended)$")
    role: str | None = Field(default=None, pattern="^(owner|employee)$")
    display_name: str | None = Field(default=None, max_length=80)
    permissions: dict[str, bool] | None = None


class BusinessCreateIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    owner_email: str = Field(min_length=5, max_length=200)
    owner_password: str = Field(min_length=8, max_length=72)
    owner_name: str | None = Field(default=None, max_length=80)
    timezone: str = Field(default="Asia/Kolkata", max_length=64)
    phone: str | None = Field(default=None, max_length=40)


class BusinessStatusIn(BaseModel):
    status: str = Field(pattern="^(active|suspended)$")


@router.get("/businesses")
def list_businesses(
    db: Session = Depends(get_db),
    admin: AuthContext = Depends(require_platform_admin),
) -> dict:
    return {"items": developer.list_businesses(db)}


@router.get("/businesses/{shop_id}")
def business_detail(
    shop_id: UUID,
    db: Session = Depends(get_db),
    admin: AuthContext = Depends(require_platform_admin),
) -> dict:
    detail = developer.business_detail(db, shop_id)
    log_platform_action(db, admin.user_id, "business.inspect", affected_shop_id=shop_id)
    db.commit()
    return detail


@router.post("/businesses", status_code=status.HTTP_201_CREATED)
def create_business(
    payload: BusinessCreateIn,
    db: Session = Depends(get_db),
    admin: AuthContext = Depends(require_platform_admin),
) -> dict:
    """Create the business, its settings row and its owner login in one flow."""
    from ..services.business import create_business as _create

    return _create(
        db,
        admin.user_id,
        name=payload.name,
        owner_email=payload.owner_email,
        owner_password=payload.owner_password,
        owner_name=payload.owner_name,
        timezone=payload.timezone,
        phone=payload.phone,
    )


@router.patch("/businesses/{shop_id}/status")
def set_business_status(
    shop_id: UUID,
    payload: BusinessStatusIn,
    db: Session = Depends(get_db),
    admin: AuthContext = Depends(require_platform_admin),
) -> dict:
    return developer.set_business_status(db, admin.user_id, shop_id, payload.status)


@router.get("/accounts")
def list_accounts(
    db: Session = Depends(get_db),
    admin: AuthContext = Depends(require_platform_admin),
) -> dict:
    return {"items": accounts.list_accounts(db)}


@router.post("/accounts", status_code=status.HTTP_201_CREATED)
def create_account(
    payload: AccountCreateIn,
    db: Session = Depends(get_db),
    admin: AuthContext = Depends(require_platform_admin),
) -> dict:
    """Provision a login. Public registration stays closed; this is the only entry point."""
    return accounts.create_account(
        db,
        admin.user_id,
        email=payload.email,
        password=payload.password,
        role=payload.role,
        shop_id=payload.shop_id,
        display_name=payload.display_name,
        permissions=payload.permissions,
    )


@router.patch("/accounts/{user_id}")
def update_account(
    user_id: UUID,
    payload: AccountUpdateIn,
    db: Session = Depends(get_db),
    admin: AuthContext = Depends(require_platform_admin),
) -> dict:
    return accounts.update_account(
        db,
        admin.user_id,
        user_id,
        status=payload.status,
        role=payload.role,
        display_name=payload.display_name,
        permissions=payload.permissions,
    )


@router.get("/monitoring")
def monitoring(
    db: Session = Depends(get_db),
    admin: AuthContext = Depends(require_platform_admin),
) -> dict:
    return developer.monitoring(db)


@router.get("/audit")
def audit(
    limit: int = 50,
    db: Session = Depends(get_db),
    admin: AuthContext = Depends(require_platform_admin),
) -> dict:
    return {"items": developer.audit_trail(db, limit=limit)}


@router.get("/overview")
def overview(
    db: Session = Depends(get_db),
    admin: AuthContext = Depends(require_platform_admin),
) -> dict:
    """One call for the developer home screen: businesses, headcount and error counts."""
    businesses = developer.list_businesses(db)
    stats = developer.monitoring(db)
    if not businesses:
        raise ApiError(404, "NO_BUSINESSES", "No businesses have been provisioned yet.")
    return {
        "developer": admin.display_name or "Developer",
        "business_count": len(businesses),
        "businesses": businesses,
        "monitoring": {
            "errors_last_24h": stats["errors_last_24h"],
            "active_businesses": stats["active_businesses"],
            "active_owners": stats["active_owners"],
            "active_employees": stats["active_employees"],
            "suspended_accounts": stats["suspended_accounts"],
        },
    }
