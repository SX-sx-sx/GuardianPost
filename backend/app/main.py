"""GuardianPost FastAPI application entrypoint."""
from __future__ import annotations

import logging

from fastapi import FastAPI, Request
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


@app.middleware("http")
async def security_headers(request: Request, call_next):
    """Baseline hardening headers on every response. HSTS only when serving
    over TLS (cookie_secure implies a production HTTPS deployment)."""
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    # API serves JSON only; deny embedding and inline scripts outright.
    response.headers.setdefault(
        "Content-Security-Policy",
        "default-src 'none'; frame-ancestors 'none'",
    )
    if settings.cookie_secure:
        response.headers.setdefault(
            "Strict-Transport-Security", "max-age=63072000; includeSubDomains"
        )
    return response


_logger = logging.getLogger(__name__)


@app.on_event("startup")
async def _start_warmer() -> None:
    """Background warmer: periodically regenerate expiring safety profiles so the
    Analysis page is ready instantly. Only refreshes profiles already in cache."""
    if not settings.analysis_warm_enabled:
        return
    import asyncio
    from app.services import analysis_cache

    async def loop() -> None:
        interval = max(60, settings.analysis_warm_interval_minutes * 60)
        while True:
            await asyncio.sleep(interval)
            try:
                await asyncio.to_thread(analysis_cache.warm_expiring)
            except Exception as exc:  # warmer must never crash the app
                _logger.warning("analysis warmer error: %s", exc)

    asyncio.create_task(loop())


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
