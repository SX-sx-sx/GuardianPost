"""GuardianPost FastAPI application entrypoint."""
from __future__ import annotations

import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.db import init_db
from app.routes import (
    alerts_routes,
    analysis as analysis_routes,
    auth_routes,
    calendar,
    check,
    content,
    documents,
    family,
    household,
    simulate,
)

logging.basicConfig(level=logging.INFO)

settings = get_settings()

app = FastAPI(title="GuardianPost API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.origins_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE"],
    allow_headers=["Content-Type", "X-CSRF-Token"],
)


_logger = logging.getLogger(__name__)


@app.on_event("startup")
def _on_startup() -> None:
    init_db()
    if settings.demo_expose_reset_token:
        if settings.cookie_secure:
            raise RuntimeError(
                "LS_DEMO_EXPOSE_RESET_TOKEN must not be enabled when "
                "LS_COOKIE_SECURE=true (production). Disable this flag before starting."
            )
        _logger.warning(
            "LS_DEMO_EXPOSE_RESET_TOKEN is enabled — password-reset tokens are "
            "returned in API responses. Disable this flag in production."
        )


@app.get("/healthz")
def healthz() -> dict:
    return {"status": "ok"}


app.include_router(auth_routes.router)
app.include_router(documents.router)
app.include_router(family.router)
app.include_router(check.router)
app.include_router(content.router)
app.include_router(alerts_routes.router)
app.include_router(calendar.router)
app.include_router(household.router)
app.include_router(analysis_routes.router)
app.include_router(simulate.router)
