"""Phase 0 API contract test fixtures.

These tests verify HTTP behaviour, auth enforcement, shop scoping, error envelopes, and rate limiting.
Real PostgreSQL transaction/concurrency tests are added once the owner's Supabase test database is provisioned.
"""
import uuid
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.core import db as db_module
from app.core.errors import ApiError
from app.core.security import get_token_verifier
from app.main import create_app
from app.models import Shop, ShopSettings

SHOP_ID = uuid.UUID("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa")
USER_ID = uuid.UUID("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb")


@dataclass
class FakeRow:
    data: dict[str, Any]

    def mappings(self):
        return self

    def first(self):
        return self.data if self.data else None

    def scalar_one_or_none(self):
        return self.data.get('order') if isinstance(self.data, dict) else None


class FakeSession:
    def __init__(self, linked: bool = True) -> None:
        self.linked = linked
        # Phase 2 knobs: role of the membership, membership/shop status, developer flag.
        self.role = "owner"
        self.member_status = "active"
        self.shop_status = "active"
        self.platform_admin = False
        self.permissions: dict[str, bool] = {}
        self.order = None
        self.rls_claims: list[str] = []
        self.rls_role_set = False
        self.shop = Shop(
            id=SHOP_ID,
            name="Shivaay Laundry & Dry Cleaners",
            slug="shivaay-laundry",
            currency="INR",
            timezone="Asia/Kolkata",
            created_at=datetime.now(timezone.utc),
            updated_at=datetime.now(timezone.utc),
        )
        self.settings = ShopSettings(
            shop_id=SHOP_ID,
            receipt_header="SHIVAAY LAUNDRY & DRY CLEANERS",
            receipt_footer="Please keep your token number for collection.",
            upi_id=None,
            upi_qr_storage_path=None,
            token_max=99999,
            created_at=datetime.now(timezone.utc),
            updated_at=datetime.now(timezone.utc),
        )

    def execute(self, statement, params=None):
        sql = str(statement)
        if sql.strip() == "SELECT 1":
            return FakeRow({"1": 1})
        if "request.jwt.claims" in sql:
            self.rls_claims.append(params["claims"])
            return FakeRow({})
        if "SET LOCAL ROLE" in sql:
            self.rls_role_set = True
            return FakeRow({})
        if sql.strip().startswith("INSERT INTO activity_logs") or sql.strip().startswith("INSERT INTO platform_audit_logs"):
            return FakeRow({})
        if "FROM platform_admins" in sql:
            return FakeRow({"display_name": "Developer"}) if self.platform_admin else FakeRow({})
        if "FROM orders" in sql:
            return FakeRow({'order': self.order})
        if "FROM laundydesk_membership()" in sql:
            if not self.linked:
                return FakeRow({})
            return FakeRow(
                {
                    "shop_id": SHOP_ID,
                    "role": self.role,
                    "status": self.member_status,
                    "display_name": None,
                    "permissions": self.permissions,
                    "shop_status": self.shop_status,
                }
            )
        if "FROM shop_members" in sql:
            if not self.linked:
                return FakeRow({})
            return FakeRow(
                {
                    "shop_id": SHOP_ID,
                    "role": self.role,
                    "status": self.member_status,
                    "display_name": None,
                    "permissions": self.permissions,
                    "shop_status": self.shop_status,
                }
            )
        raise AssertionError(f"Unexpected SQL in Phase 0 test: {sql}")

    def begin_nested(self):
        class _Ctx:
            def __enter__(self_inner):
                return self_inner

            def __exit__(self_inner, *exc):
                return False

        return _Ctx()

    def commit(self) -> None:
        pass

    def rollback(self) -> None:
        pass

    def add(self, _obj) -> None:
        pass

    def get(self, model, identifier):
        if model is Shop and identifier == SHOP_ID:
            return self.shop
        if model is ShopSettings and identifier == SHOP_ID:
            return self.settings
        return None

    def close(self) -> None:
        pass


class FakeVerifier:
    def __init__(self, claims: dict[str, Any] | None = None, error: ApiError | None = None) -> None:
        self.claims = claims or {"sub": str(USER_ID)}
        self.error = error

    def verify(self, token: str):
        if self.error:
            raise self.error
        if token != "valid.jwt.token":
            raise ApiError(401, "INVALID_TOKEN", "Session is invalid or expired.")
        return self.claims


@pytest.fixture
def fake_session() -> FakeSession:
    return FakeSession()


@pytest.fixture
def client(fake_session: FakeSession, monkeypatch):
    app = create_app()
    app.dependency_overrides[db_module.get_db] = lambda: fake_session
    app.dependency_overrides[get_token_verifier] = lambda: FakeVerifier()
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture
def auth_headers() -> dict[str, str]:
    return {"Authorization": "Bearer valid.jwt.token"}
