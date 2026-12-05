"""SQLAlchemy database engine, session management, and declarative base."""

import threading
from pathlib import Path
from typing import Generator

from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import get_settings


class Base(DeclarativeBase):
    """Base class for all ORM models."""


def _prepare_sqlite_path(database_url: str) -> str:
    """Ensure SQLite directory is writable; fall back to /tmp/rams.db if read-only."""
    if not database_url.startswith("sqlite") or ":memory:" in database_url:
        return database_url
    try:
        if ":////" in database_url:
            db_file = "/" + database_url.split(":////", 1)[1]
            Path(db_file).parent.mkdir(parents=True, exist_ok=True)
        elif ":///" in database_url:
            db_file = database_url.split(":///", 1)[1]
            Path(db_file).parent.mkdir(parents=True, exist_ok=True)
        return database_url
    except OSError:
        fallback = Path("/tmp/rams.db")
        fallback.parent.mkdir(parents=True, exist_ok=True)
        return "sqlite:////tmp/rams.db"


def _make_engine(database_url: str):
    database_url = _prepare_sqlite_path(database_url)
    connect_args = {}
    if database_url.startswith("sqlite"):
        connect_args["check_same_thread"] = False

    engine = create_engine(
        database_url,
        connect_args=connect_args,
        pool_pre_ping=True,
        future=True,
    )

    if database_url.startswith("sqlite"):
        @event.listens_for(engine, "connect")
        def _set_sqlite_pragma(dbapi_connection, _connection_record):
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.execute("PRAGMA busy_timeout=5000")
            cursor.close()

    return engine


settings = get_settings()
engine = _make_engine(settings.DATABASE_URL)
SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    expire_on_commit=False,
    bind=engine,
    future=True,
)

_init_lock = threading.Lock()
_initialized = False


def ensure_db_initialized() -> None:
    """Idempotently create schema and seed demo data (safe for serverless cold starts)."""
    global _initialized
    if _initialized:
        return
    with _init_lock:
        if _initialized:
            return
        from app import models  # noqa: F401
        from app.services.seed_service import seed_demo_data

        Base.metadata.create_all(bind=engine)
        if get_settings().SEED_DEMO_DATA:
            db = SessionLocal()
            try:
                seed_demo_data(db)
            except Exception:
                db.rollback()
                raise
            finally:
                db.close()
        _initialized = True


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency yielding a scoped SQLAlchemy session."""
    ensure_db_initialized()
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
