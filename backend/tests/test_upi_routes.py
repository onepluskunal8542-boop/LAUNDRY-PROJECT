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


def test_upi_link_409s_when_shop_has_no_upi_id(client, auth_headers, fake_session):
    # The Phase 0 fixture shop has upi_id = None but an existing order row.
    fake_session.order = object()
    response = client.get(f"/orders/{ORDER_ID}/upi-link", headers=auth_headers)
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
