"""Database engine, session management, health check, and transaction-scoped RLS context."""
import json
from collections.abc import Generator
from uuid import UUID

from sqlalchemy import Engine, create_engine, text
from sqlalchemy.orm import Session, sessionmaker

from .config import get_settings
from .errors import ApiError

_engine: Engine | None = None
_session_factory: sessionmaker[Session] | None = None


def get_engine() -> Engine | None:
    global _engine, _session_factory
    url = get_settings().database_url
    if not url:
        return None
    if _engine is None:
        _engine = create_engine(
            url,
            pool_pre_ping=True,
            pool_size=5,
            max_overflow=5,
            connect_args={"connect_timeout": 10},
        )
        _session_factory = sessionmaker(bind=_engine, autoflush=False, expire_on_commit=False)
    return _engine


def get_db() -> Generator[Session, None, None]:
    factory = _session_factory
    if factory is None:
        get_engine()
        factory = _session_factory
    if factory is None:
        raise ApiError(503, "DATABASE_NOT_CONFIGURED", "Database connection is not configured.")
    db = factory()
    try:
        yield db
    finally:
        db.close()


def check_database(db: Session) -> bool:
    try:
        db.execute(text("SELECT 1"))
        return True
    except Exception:
        return False


def apply_rls_context(db: Session, user_id: UUID) -> None:
    """Bind the verified Supabase user to this transaction so PostgreSQL RLS applies."""
    claims = json.dumps({"sub": str(user_id), "role": "authenticated"})
    db.execute(text("SELECT set_config('request.jwt.claims', :claims, true)"), {"claims": claims})
    db.execute(text("SET LOCAL ROLE authenticated"))


def clear_rls_context(db: Session) -> None:
    """Return the session to the privileged database role.

    Only used by platform (developer) endpoints, and only *after* the caller has been
    verified as a platform admin: those queries legitimately span businesses and read
    `auth.users` for account administration, which the `authenticated` role may not do.
    """
    try:
        db.execute(text("RESET ROLE"))
    except Exception:  # pragma: no cover - already privileged
        pass
