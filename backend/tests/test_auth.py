"""Authentication, shop ownership, error envelope, and rate-limit tests."""
import json

from app.core.errors import ApiError
from app.core.security import get_token_verifier
from tests.conftest import FakeSession, FakeVerifier, SHOP_ID, USER_ID


def test_me_requires_bearer_token(client):
    response = client.get("/me")
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "MISSING_TOKEN"


def test_me_rejects_invalid_token(client):
    response = client.get("/me", headers={"Authorization": "Bearer bad.token"})
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "INVALID_TOKEN"


def test_me_returns_shop_and_applies_rls_context(client, fake_session, auth_headers):
    response = client.get("/me", headers=auth_headers)
    assert response.status_code == 200
    body = response.json()
    assert body["shop"]["id"] == str(SHOP_ID)
    assert body["shop"]["name"] == "Shivaay Laundry & Dry Cleaners"
    assert body["settings"]["receipt_header"] == "SHIVAAY LAUNDRY & DRY CLEANERS"
    assert body["settings"]["token_max"] == 99999
    assert body["role"] == "owner"
    assert fake_session.rls_role_set is True
    assert json.loads(fake_session.rls_claims[-1])["sub"] == str(USER_ID)


def test_me_rejects_account_without_shop_membership(client, fake_session, auth_headers):
    fake_session.linked = False
    response = client.get("/me", headers=auth_headers)
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "NO_SHOP_ACCESS"


def test_me_propagates_verifier_error_envelope(client, auth_headers):
    client.app.dependency_overrides[get_token_verifier] = lambda: FakeVerifier(
        error=ApiError(401, "INVALID_TOKEN", "Session is invalid or expired. Please sign in again.")
    )
    response = client.get("/me", headers=auth_headers)
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "INVALID_TOKEN"


def test_write_rate_limit_returns_429(monkeypatch):
    from app.core.config import Settings, get_settings
    from app.main import create_app
    from fastapi.testclient import TestClient

    get_settings.cache_clear()
    monkeypatch.setenv("RATE_LIMIT_PER_MINUTE", "2")
    get_settings.cache_clear()
    app = create_app()
    app.dependency_overrides[__import__("app.core.db", fromlist=["get_db"]).get_db] = lambda: FakeSession()
    with TestClient(app) as c:
        assert c.get("/health").status_code == 200
        first = c.post("/me")
        second = c.post("/me")
        third = c.post("/me")
        assert first.status_code == 405
        assert second.status_code == 405
        assert third.status_code == 429
        assert third.json()["error"]["code"] == "RATE_LIMITED"
    get_settings.cache_clear()
