"""Authentication → identity, role, shop and permissions.

Three access levels exist:

* **developer** — a row in `platform_admins`. No shop membership, cannot be produced by
  public registration, and never granted because a client asked for it.
* **owner** — `shop_members.role = 'owner'`. Full control of one shop.
* **employee** — `shop_members.role = 'employee'`. Shop operations, no shop-wide money
  aggregates, no settings, no role changes.

Every business endpoint resolves the caller through this module on every request, so a
suspended account, a deleted membership or an edited role takes effect immediately — no
token carries a role.
"""
from dataclasses import dataclass, field
from uuid import UUID

from fastapi import Depends, Request
from sqlalchemy import text
from sqlalchemy.orm import Session

from ..core.db import apply_rls_context, get_db
from ..core.errors import ApiError
from ..core.security import TokenVerifier, get_token_verifier

# Capability names used by require_permission() and by the app to hide what it cannot do.
PERM_VERIFY_UPI = "payment.verify_upi"
PERM_CLOSE_ORDER = "order.close"
PERM_ANALYTICS = "analytics.view"
PERM_SETTINGS = "settings.manage"
PERM_STAFF_VIEW = "staff.view"

OWNER_PERMISSIONS: dict[str, bool] = {
    PERM_VERIFY_UPI: True,
    PERM_CLOSE_ORDER: True,
    PERM_ANALYTICS: True,
    PERM_SETTINGS: True,
    PERM_STAFF_VIEW: True,
}

# Employee defaults: they may do the counter work, but the owner's money analytics and the
# shop settings stay closed. Both switches can be turned off per employee in the database.
EMPLOYEE_PERMISSIONS: dict[str, bool] = {
    PERM_VERIFY_UPI: True,
    PERM_CLOSE_ORDER: True,
    PERM_ANALYTICS: False,
    PERM_SETTINGS: False,
    PERM_STAFF_VIEW: False,
}

DEVELOPER_PERMISSIONS: dict[str, bool] = {}


@dataclass(frozen=True)
class AuthContext:
    user_id: UUID
    role: str  # 'developer' | 'owner' | 'employee'
    shop_id: UUID | None
    display_name: str | None = None
    permissions: dict[str, bool] = field(default_factory=dict)
    is_platform_admin: bool = False

    def can(self, permission: str) -> bool:
        if self.is_platform_admin:
            return True
        return bool(self.permissions.get(permission))


def permissions_for(role: str, overrides: dict | None) -> dict[str, bool]:
    base = dict(OWNER_PERMISSIONS if role == "owner" else EMPLOYEE_PERMISSIONS)
    for key, value in (overrides or {}).items():
        if isinstance(value, bool):
            base[key] = value
    return base


def _claims_from_request(
    request: Request, db: Session, verifier: TokenVerifier
) -> tuple[UUID, dict]:
    header = request.headers.get("Authorization", "")
    parts = header.split()
    if len(parts) != 2 or parts[0].lower() != "bearer":
        raise ApiError(401, "MISSING_TOKEN", "Please sign in to continue.")

    claims = verifier.verify(parts[1])
    try:
        user_id = UUID(str(claims["sub"]))
    except (ValueError, TypeError) as exc:
        raise ApiError(401, "INVALID_TOKEN", "Session is invalid. Please sign in again.") from exc

    apply_rls_context(db, user_id)
    return user_id, claims


def get_identity(
    request: Request,
    db: Session = Depends(get_db),
    verifier: TokenVerifier = Depends(get_token_verifier),
) -> AuthContext:
    """Who is calling — developer, owner or employee — without requiring a shop."""
    user_id, _claims = _claims_from_request(request, db, verifier)

    admin = db.execute(
        text("SELECT display_name FROM platform_admins WHERE user_id = :uid"),
        {"uid": str(user_id)},
    ).mappings().first()
    if admin is not None:
        return AuthContext(
            user_id=user_id,
            role="developer",
            shop_id=None,
            display_name=admin["display_name"],
            permissions=dict(DEVELOPER_PERMISSIONS),
            is_platform_admin=True,
        )

    # SECURITY DEFINER lookup so a suspended membership is still identified (and told why)
    # instead of being indistinguishable from "no shop".
    row = db.execute(text("SELECT * FROM laundydesk_membership()")).mappings().first()

    if row is None:
        raise ApiError(
            403,
            "NO_SHOP_ACCESS",
            "This account is not linked to a shop. Contact the platform administrator.",
        )
    if row["status"] != "active":
        raise ApiError(403, "ACCOUNT_SUSPENDED", "This account has been suspended. Contact your shop owner.")
    if row["shop_status"] != "active":
        raise ApiError(403, "BUSINESS_SUSPENDED", "This business is suspended. Contact the platform administrator.")

    role = row["role"]
    return AuthContext(
        user_id=user_id,
        role=role,
        shop_id=row["shop_id"],
        display_name=row["display_name"],
        permissions=permissions_for(role, row["permissions"]),
    )


def get_auth_context(auth: AuthContext = Depends(get_identity)) -> AuthContext:
    """A shop-scoped caller. Developers must use the /dev endpoints instead."""
    if auth.shop_id is None:
        raise ApiError(
            403,
            "SHOP_REQUIRED",
            "This endpoint belongs to a shop. Developer accounts use the platform console.",
        )
    return auth


def require_permission(permission: str):
    """Dependency factory: 403 unless the caller's role/permissions allow it."""

    def _dependency(auth: AuthContext = Depends(get_auth_context)) -> AuthContext:
        if not auth.can(permission):
            raise ApiError(
                403,
                "PERMISSION_DENIED",
                "Your account is not allowed to do this. Ask the shop owner.",
                {"permission": permission},
            )
        return auth

    return _dependency


def require_platform_admin(auth: AuthContext = Depends(get_identity)) -> AuthContext:
    if not auth.is_platform_admin:
        # Deliberately vague: a shop account should not learn what /dev contains.
        raise ApiError(403, "PERMISSION_DENIED", "This area is restricted.")
    return auth


def require_owner(auth: AuthContext = Depends(get_auth_context)) -> AuthContext:
    if auth.role != "owner":
        raise ApiError(403, "OWNER_ONLY", "Only the shop owner can do this.")
    return auth
