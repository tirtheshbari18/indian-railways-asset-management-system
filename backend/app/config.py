"""Application settings loaded from environment variables (local + Vercel serverless compatible)."""

import os
from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent
IS_VERCEL = os.getenv("VERCEL") == "1"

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
        if isinstance(value, str):
            v = value.strip()
            if v.startswith("postgres://"):
                return "postgresql+psycopg://" + v[len("postgres://") :]
            if v.startswith("postgresql://"):
                return "postgresql+psycopg://" + v[len("postgresql://") :]
            return v
        return value

    @property
    def cors_origin_list(self) -> List[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]

    @property
    def upload_path(self) -> Path:
        p = Path(self.UPLOAD_DIR)
        p.mkdir(parents=True, exist_ok=True)
        return p


@lru_cache
def get_settings() -> Settings:
    return Settings()
