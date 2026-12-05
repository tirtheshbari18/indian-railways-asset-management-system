"""FastAPI application entry point for the Railway Asset Management System (RAMS)."""

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.config import get_settings
from app.database import ensure_db_initialized
from app.models import *  # noqa: F401, F403 - register models with Base.metadata
from app.routers import (
    assets,
    attachments,
    audit,
    auth,
    categories,
    defects,
    inspections,
    locations,
    maintenance,
    notifications,
    reports,
    users,
    work_orders,
)

logger = logging.getLogger("rams")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    try:
        ensure_db_initialized()
    except Exception as exc:
        logger.warning("Deferred DB initialization due to startup error: %s", exc)
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title=settings.APP_NAME,
        description=(
            "Portfolio-grade asset lifecycle, inspection, defect, and maintenance planning platform "
            "for railway infrastructure inventory. Record-keeping and maintenance-planning only — "
            "does not control or configure railway equipment."
        ),
        version="1.0.0",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(_request: Request, exc: Exception):
        logger.exception("Unhandled exception in RAMS API: %s", exc)
        return JSONResponse(
            status_code=500,
            content={"detail": f"Internal server error ({type(exc).__name__}): {exc}"},
        )

    @app.get("/api/health", tags=["Health"])
    def health_check(check_db: bool = False):
        db_scheme = settings.DATABASE_URL.split(":", 1)[0]
        if check_db:
            ensure_db_initialized()
        return {
            "status": "ok",
            "app": settings.APP_NAME,
            "environment": settings.APP_ENV,
            "database_backend": db_scheme,
            "scope_notice": "Asset record-keeping and maintenance planning only.",
        }

    api_prefix = "/api/v1"
    for router in (
        auth.router,
        users.router,
        locations.router,
        categories.router,
        assets.router,
        inspections.router,
        defects.router,
        maintenance.router,
        work_orders.router,
        attachments.router,
        notifications.router,
        reports.router,
        audit.router,
    ):
        app.include_router(router, prefix=api_prefix)

    return app


app = create_app()
