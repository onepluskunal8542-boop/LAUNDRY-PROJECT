"""HTTP contract tests for the UPI QR endpoints: auth enforcement and configuration errors."""
import uuid

from app.models import ShopSettings

ORDER_ID = uuid.UUID("cccccccc-cccc-4ccc-8ccc-cccccccccccc")


def test_upi_link_requires_auth(client):
    assert client.get(f"/orders/{ORDER_ID}/upi-link").status_code == 401


def test_upi_qr_requires_auth(client):
    assert client.get(f"/orders/{ORDER_ID}/upi-qr").status_code == 401


def test_upi_link_404s_for_an_order_outside_the_shop(client, auth_headers):
    response = client.get(f"/orders/{ORDER_ID}/upi-link", headers=auth_headers)
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "ORDER_NOT_FOUND"


def test_upi_qr_409s_when_there_is_neither_upi_id_nor_uploaded_image(client, auth_headers, fake_session, monkeypatch):
    """No uploaded image and no UPI ID → the app is told to configure one instead of 500ing."""
    from app.services import upi_qr as upi_qr_service

    fake_session.order = object()
    monkeypatch.setattr(
        upi_qr_service,
        "upi_link",
        lambda db, auth, order_id: {"payload": None, "shop_name": "Shop", "upi_id": None, "source": "generated", "amount": "0.00"},
    )
    response = client.get(f"/orders/{ORDER_ID}/upi-qr", headers=auth_headers)
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "UPI_NOT_CONFIGURED"


def test_settings_fixture_can_carry_a_upi_id(fake_session):
    fake_session.settings = ShopSettings(
        shop_id=fake_session.shop.id,
        receipt_header="SHIVAAY LAUNDRY & DRY CLEANERS",
        receipt_footer="Thank you",
        upi_id="shivaay@upi",
        upi_qr_storage_path=None,
        token_max=99999,
        created_at=fake_session.shop.created_at,
        updated_at=fake_session.shop.updated_at,
    )
    assert fake_session.settings.upi_id == "shivaay@upi"
