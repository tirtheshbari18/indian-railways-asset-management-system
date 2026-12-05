"""Authentication and Role-Based Access Control (RBAC) tests."""

from tests.conftest import auth_header


def test_unauthenticated_access_is_rejected(client_and_db):
    client, _ = client_and_db
    res = client.get("/api/v1/assets")
    assert res.status_code == 401


def test_login_and_me_for_seeded_roles(client_and_db):
    client, _ = client_and_db
    headers = auth_header(client, "supervisor", "Super@1234")
    me = client.get("/api/v1/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["role"] == "SUPERVISOR"

    # Case-insensitive username lookup also succeeds
    headers_upper = auth_header(client, "SUPERVISOR", "Super@1234")
    assert "Authorization" in headers_upper


def test_settings_blank_database_url_and_seed_idempotency(client_and_db):
    from app.config import Settings
    from app.services.seed_service import seed_demo_data

    s = Settings(DATABASE_URL="   ")
    assert s.DATABASE_URL.startswith("sqlite:///")

    s_pg = Settings(DATABASE_URL="postgres://user:pass@host:5432/db")
    assert s_pg.DATABASE_URL == "postgresql+psycopg://user:pass@host:5432/db"

    _, SessionLocal = client_and_db
    db = SessionLocal()
    try:
        assert seed_demo_data(db) is False
    finally:
        db.close()


def test_bad_password_returns_401(client_and_db):
    client, _ = client_and_db
    res = client.post("/api/v1/auth/login", json={"username": "admin", "password": "wrong-password"})
    assert res.status_code == 401


def test_viewer_cannot_mutate_assets_or_users(client_and_db):
    client, _ = client_and_db
    viewer_headers = auth_header(client, "viewer", "Viewr@1234")

    res_create_asset = client.post(
        "/api/v1/assets",
        headers=viewer_headers,
        json={
            "asset_code": "TEST-VIEWER-001",
            "name": "Unauthorized Asset",
            "category_id": 1,
            "location_id": 1,
            "owner_department": "Civil Engineering",
        },
    )
    assert res_create_asset.status_code == 403

    res_list_users = client.get("/api/v1/users", headers=viewer_headers)
    assert res_list_users.status_code == 403


def test_only_admin_can_create_users(client_and_db):
    client, _ = client_and_db
    sup_headers = auth_header(client, "supervisor", "Super@1234")
    res_sup = client.post(
        "/api/v1/users",
        headers=sup_headers,
        json={
            "username": "neweng",
            "email": "neweng@rams-demo.example.com",
            "full_name": "New Engineer",
            "password": "Password@123",
            "role": "ENGINEER",
        },
    )
    assert res_sup.status_code == 403

    admin_headers = auth_header(client, "admin", "Admin@1234")
    res_admin = client.post(
        "/api/v1/users",
        headers=admin_headers,
        json={
            "username": "neweng",
            "email": "neweng@rams-demo.example.com",
            "full_name": "New Engineer",
            "password": "Password@123",
            "role": "ENGINEER",
        },
    )
    assert res_admin.status_code == 201
    assert res_admin.json()["username"] == "neweng"
