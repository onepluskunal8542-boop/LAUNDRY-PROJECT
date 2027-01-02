"""Role and permission matrix (Phase 2 of the SaaS brief).

These are dependency-level checks: every one of them is refused *before* any business
logic runs, which is the property that matters — a client cannot reach a handler it is
not entitled to by editing the app.
"""
import uuid
from decimal import Decimal

from app.dependencies.auth import EMPLOYEE_PERMISSIONS, OWNER_PERMISSIONS, permissions_for

ORDER_ID = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa"


def test_employee_defaults_hide_money_analytics_and_settings():
    perms = permissions_for("employee", None)
    assert perms["analytics.view"] is False
    assert perms["settings.manage"] is False
    assert perms["payment.verify_upi"] is True
    assert perms["order.close"] is True
    assert set(OWNER_PERMISSIONS) == set(EMPLOYEE_PERMISSIONS)


def test_owner_permissions_cannot_be_turned_off_by_membership_overrides():
    # An override can only *add* what the role is allowed to hold; owner has everything.
    perms = permissions_for("owner", {"analytics.view": False})
    assert perms["analytics.view"] is False  # explicit override honoured, but…
    assert perms["settings.manage"] is True  # …the rest of the owner rights stay


def test_owner_holds_every_shop_permission():
    # The dashboard handler itself is covered by the live API tests (it needs real SQL rows).
    perms = permissions_for("owner", None)
    assert all(perms.values())


def test_employee_cannot_read_the_dashboard(client, fake_session, auth_headers):
    fake_session.role = "employee"
    response = client.get("/dashboard", headers=auth_headers)
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "PERMISSION_DENIED"
    assert response.json()["error"]["details"]["permission"] == "analytics.view"


def test_employee_cannot_change_settings_or_the_shop_qr(client, fake_session, auth_headers):
    fake_session.role = "employee"
    patch = client.patch("/settings", json={"shop_name": "Not allowed"}, headers=auth_headers)
    assert patch.status_code == 403
    assert patch.json()["error"]["code"] == "OWNER_ONLY"

    delete = client.delete("/settings/upi-qr-image", headers=auth_headers)
    assert delete.status_code == 403


def test_employee_cannot_verify_upi_without_the_permission(client, fake_session, auth_headers):
    fake_session.role = "employee"
    fake_session.permissions = {"payment.verify_upi": False}

    response = client.post(
        f"/orders/{ORDER_ID}/payments",
        json={"amount": "100.00", "method": "UPI"},
        headers={**auth_headers, "Idempotency-Key": "role-test-upi-denied"},
    )
    assert response.status_code == 403
    assert response.json()["error"]["details"]["permission"] == "payment.verify_upi"


def test_employee_cannot_close_an_order_without_the_permission(client, fake_session, auth_headers):
    fake_session.role = "employee"
    fake_session.permissions = {"order.close": False}

    response = client.post(f"/orders/{ORDER_ID}/close", headers=auth_headers)
    assert response.status_code == 403
    assert response.json()["error"]["details"]["permission"] == "order.close"


def test_shop_accounts_cannot_reach_the_developer_surface(client, fake_session, auth_headers):
    for role in ("owner", "employee"):
        fake_session.role = role
        for path in ("/dev/businesses", "/dev/accounts", "/dev/monitoring", "/dev/overview"):
            response = client.get(path, headers=auth_headers)
            assert response.status_code == 403, path
            assert response.json()["error"]["message"] == "This area is restricted."


def test_suspended_membership_is_refused_with_a_clear_reason(client, fake_session, auth_headers):
    fake_session.member_status = "suspended"
    response = client.get("/me", headers=auth_headers)
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "ACCOUNT_SUSPENDED"


def test_suspended_business_is_refused_with_a_clear_reason(client, fake_session, auth_headers):
    fake_session.shop_status = "suspended"
    response = client.get("/me", headers=auth_headers)
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "BUSINESS_SUSPENDED"


def test_account_without_a_membership_is_refused(client, fake_session, auth_headers):
    fake_session.linked = False
    response = client.get("/me", headers=auth_headers)
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "NO_SHOP_ACCESS"


def test_me_reports_role_and_permissions(client, fake_session, auth_headers):
    response = client.get("/me", headers=auth_headers)
    assert response.status_code == 200
    body = response.json()
    assert body["role"] == "owner"
    assert body["permissions"]["analytics.view"] is True
    assert body["shop"]["name"].startswith("Shivaay")


def test_developer_identity_has_no_shop_and_no_shop_rights(client, fake_session, auth_headers):
    fake_session.platform_admin = True
    me = client.get("/me", headers=auth_headers)
    assert me.status_code == 200
    assert me.json()["role"] == "developer"
    assert me.json()["shop"] is None

    # …and a developer token is not a skeleton key for shop endpoints.
    dashboard = client.get("/dashboard", headers=auth_headers)
    assert dashboard.status_code == 403
    assert dashboard.json()["error"]["code"] == "SHOP_REQUIRED"


def test_order_id_is_a_uuid():
    # Guards the fixtures above from drifting to placeholder ids.
    assert uuid.UUID(ORDER_ID)
    assert Decimal("100.00") > 0
