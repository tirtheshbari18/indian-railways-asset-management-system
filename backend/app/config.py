"""Application settings loaded from environment variables (local + Vercel serverless compatible)."""

import os
from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent


def is_serverless_env() -> bool:
    """Detect Vercel/Lambda or any read-only deployment container."""
    return (
        os.getenv("VERCEL") in ("1", "true", "TRUE")
        or bool(os.getenv("VERCEL_ENV"))
        or bool(os.getenv("AWS_LAMBDA_FUNCTION_NAME"))
        or not os.access(BASE_DIR, os.W_OK)
    )


IS_VERCEL = is_serverless_env()

_DEFAULT_DB_URL = (
    "sqlite:////tmp/rams.db"
    if IS_VERCEL
    else f"sqlite:///{(BASE_DIR / 'data' / 'rams.db').as_posix()}"
)
_DEFAULT_UPLOAD_DIR = "/tmp/rams_uploads" if IS_VERCEL else str(BASE_DIR / "uploads")


class Settings(BaseSettings):
    APP_NAME: str = "Railway Asset Management System (RAMS)"
    APP_ENV: str = "vercel" if IS_VERCEL else "development"
    DEBUG: bool = not IS_VERCEL

    DATABASE_URL: str = _DEFAULT_DB_URL

    JWT_SECRET_KEY: str = "dev-only-change-this-secret-key-before-deployment-9f8e7d6c5b4a"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 480

    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000"

    UPLOAD_DIR: str = _DEFAULT_UPLOAD_DIR
    MAX_UPLOAD_MB: int = 10

    SEED_DEMO_DATA: bool = True

    model_config = SettingsConfigDict(
        env_file=(str(BASE_DIR / ".env"), str(BASE_DIR.parent / ".env")),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @field_validator("DATABASE_URL", mode="before")
    @classmethod
    def _normalize_database_url(cls, value: str) -> str:
        if not isinstance(value, str) or not value.strip():
            return _DEFAULT_DB_URL
        v = value.strip()
        if v.startswith("postgres://"):
            return "postgresql+psycopg://" + v[len("postgres://") :]
        if v.startswith("postgresql://"):
            return "postgresql+psycopg://" + v[len("postgresql://") :]
        if IS_VERCEL and v.startswith("sqlite:///./"):
            return "sqlite:////tmp/rams.db"
        return v

    @field_validator("UPLOAD_DIR", mode="before")
    @classmethod
    def _normalize_upload_dir(cls, value: str) -> str:
        if not isinstance(value, str) or not value.strip():
            return _DEFAULT_UPLOAD_DIR
        if IS_VERCEL and value.strip().startswith("./"):
            return "/tmp/rams_uploads"
        return value.strip()

    @property
    def cors_origin_list(self) -> List[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]

    @property
    def upload_path(self) -> Path:
        p = Path(self.UPLOAD_DIR)
        try:
            p.mkdir(parents=True, exist_ok=True)
            return p
        except OSError:
            fallback = Path("/tmp/rams_uploads")
            fallback.mkdir(parents=True, exist_ok=True)
            return fallback


@lru_cache
def get_settings() -> Settings:
    return Settings()
