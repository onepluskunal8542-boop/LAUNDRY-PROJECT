"""Health endpoint tests."""
import pytest

from app.routers import health as health_router


def test_health_ok(client):
    response = client.get("/health")
    assert response.status_code == 200
    body = response.json()
    assert body == {"status": "ok", "database": "ok", "version": "0.1.0"}
    assert "X-Request-ID" in response.headers


def test_health_db_unavailable(client, monkeypatch):
    monkeypatch.setattr(health_router, "check_database", lambda db: False)
    response = client.get("/health")
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "DATABASE_UNAVAILABLE"


def test_openapi_available_in_development(client):
    assert client.get("/openapi.json").status_code == 200
