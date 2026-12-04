"""Shared pytest fixtures using an isolated temporary SQLite database."""

import os
from pathlib import Path
from typing import Dict

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

# Configure test environment before importing app modules
TEST_UPLOAD_DIR = Path(__file__).parent / "_test_uploads"
TEST_UPLOAD_DIR.mkdir(exist_ok=True)
os.environ["SEED_DEMO_DATA"] = "false"
os.environ["UPLOAD_DIR"] = str(TEST_UPLOAD_DIR)

from app.database import Base, get_db  # noqa: E402
from app.main import create_app  # noqa: E402
from app.services.seed_service import seed_demo_data  # noqa: E402


@pytest.fixture()
def client_and_db(tmp_path):
    db_path = tmp_path / "test_rams.db"
    engine = create_engine(
        f"sqlite:///{db_path.as_posix()}",
        connect_args={"check_same_thread": False},
        future=True,
    )

    @event.listens_for(engine, "connect")
    def _set_pragma(conn, _):
        cur = conn.cursor()
        cur.execute("PRAGMA foreign_keys=ON")
        cur.close()

    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine, future=True)
    Base.metadata.create_all(bind=engine)

    db = TestingSessionLocal()
    seed_demo_data(db)
    db.close()

    app = create_app()

    def override_get_db():
        session = TestingSessionLocal()
        try:
            yield session
        finally:
            session.close()

    app.dependency_overrides[get_db] = override_get_db

    with TestClient(app) as test_client:
        yield test_client, TestingSessionLocal

    Base.metadata.drop_all(bind=engine)
    engine.dispose()


def auth_header(client: TestClient, username: str, password: str) -> Dict[str, str]:
    res = client.post("/api/v1/auth/login", json={"username": username, "password": password})
    assert res.status_code == 200, res.text
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}
