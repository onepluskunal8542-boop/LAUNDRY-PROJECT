"""Authentication dependency: verified JWT -> shop ownership, applied to every business endpoint."""
from dataclasses import dataclass
from uuid import UUID

from fastapi import Depends, Request
from sqlalchemy import text
from sqlalchemy.orm import Session

from ..core.db import apply_rls_context, get_db
from ..core.errors import ApiError
from ..core.security import TokenVerifier, get_token_verifier


@dataclass(frozen=True)
class AuthContext:
    user_id: UUID
    shop_id: UUID
    role: str


def get_auth_context(
    request: Request,
    db: Session = Depends(get_db),
    verifier: TokenVerifier = Depends(get_token_verifier),
) -> AuthContext:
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
    row = db.execute(
        text("SELECT shop_id, role FROM shop_members WHERE user_id = :uid"),
        {"uid": str(user_id)},
    ).mappings().first()
    if row is None:
        raise ApiError(403, "NO_SHOP_ACCESS", "This account is not linked to a shop. Contact support.")

    return AuthContext(user_id=user_id, shop_id=row["shop_id"], role=row["role"])
