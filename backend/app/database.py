"""SQLAlchemy database engine, session management, and declarative base."""

import threading
from pathlib import Path
from typing import Generator
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import get_settings


class Base(DeclarativeBase):
    """Base class for all ORM models."""


def _sanitize_database_url(database_url: str) -> str:
    """Strip unsupported pooler query params (e.g. pgbouncer=true) from Postgres URLs."""
    if not database_url.startswith("postgresql"):
        return database_url
    parts = urlsplit(database_url)
    if not parts.query:
        return database_url
    filtered = [
        (k, v)
        for k, v in parse_qsl(parts.query, keep_blank_values=True)
        if k.lower() not in {"pgbouncer", "supa", "connection_limit"}
    ]
    return urlunsplit((parts.scheme, parts.netloc, parts.path, urlencode(filtered), parts.fragment))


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
    database_url = _sanitize_database_url(_prepare_sqlite_path(database_url))
    connect_args = {}
    if database_url.startswith("sqlite"):
        connect_args["check_same_thread"] = False

    eng = create_engine(
        database_url,
        connect_args=connect_args,
        pool_pre_ping=True,
        future=True,
    )

    if database_url.startswith("sqlite"):
        @event.listens_for(eng, "connect")
        def _set_sqlite_pragma(dbapi_connection, _connection_record):
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.execute("PRAGMA busy_timeout=5000")
            cursor.close()

    return eng


_engine_lock = threading.Lock()
_engine = None
_SessionLocal = None


def get_engine():
    """Lazily initialize the SQLAlchemy engine (avoids import-time crashes in serverless)."""
    global _engine, _SessionLocal
    if _engine is None:
        with _engine_lock:
            if _engine is None:
                _engine = _make_engine(get_settings().DATABASE_URL)
                _SessionLocal = sessionmaker(
                    autocommit=False,
                    autoflush=False,
                    expire_on_commit=False,
                    bind=_engine,
                    future=True,
                )
    return _engine


def get_session_local():
    get_engine()
    return _SessionLocal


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

        eng = get_engine()
        Base.metadata.create_all(bind=eng)
        if get_settings().SEED_DEMO_DATA:
            session_factory = get_session_local()
            db = session_factory()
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
    session_factory = get_session_local()
    db = session_factory()
    try:
        yield db
    finally:
        db.close()
