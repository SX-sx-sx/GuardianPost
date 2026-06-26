"""Environment-driven settings for GuardianPost.

Every option has a safe default so the app runs fully offline with no secrets.
"""
from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path
from typing import List, Optional

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent
DEFAULT_DATA_DIR = BACKEND_DIR / "data"
DB_FILENAME = "guardianpost.db"
LEGACY_DB_FILENAME = "lettersafe.db"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="LS_", env_file=".env", extra="ignore")

    # Server
    host: str = "127.0.0.1"
    port: int = 8000
    allowed_origins: str = "http://localhost:3000,http://127.0.0.1:3000"

    # Storage
    database_url: Optional[str] = None
    upload_dir: Optional[str] = None

    # Privacy toggles
    redact_pii: bool = True
    enable_ocr: bool = True

    # Optional LLM — hybrid routes OpenRouter (text) + Ollama (JSON) with failover
    enable_llm: bool = False
    llm_provider: str = "hybrid"  # hybrid | ollama | openrouter
    llm_model: str = "llama3.1:8b"  # Ollama model
    llm_openrouter_model: str = "openrouter/free"  # fast cloud model for explanations
    llm_latency_threshold: float = 45.0
    llm_error_rate_threshold: float = 0.5
    ollama_base_url: str = "http://localhost:11434"
    openrouter_api_key: Optional[str] = None

    # Optional alert channels
    alert_email_enabled: bool = False
    alert_telegram_enabled: bool = False

    # Base URL for absolute links in emails (must be set to the frontend origin in production)
    base_url: str = "http://localhost:3000"

    # Demo: return password-reset URL in API response (no real email)
    demo_expose_reset_token: bool = False

    # Set True in production (HTTPS) so session/CSRF cookies require TLS
    cookie_secure: bool = False

    # Safety-profile (analysis) cache: how long a generated profile stays fresh,
    # and how often the background warmer regenerates expiring entries.
    analysis_cache_ttl_minutes: int = 360       # 6 hours
    analysis_warm_interval_minutes: int = 15    # background refresh sweep cadence
    analysis_warm_enabled: bool = True

    @property
    def origins_list(self) -> List[str]:
        from urllib.parse import urlparse
        origins = [o.strip() for o in self.allowed_origins.split(",") if o.strip()]
        for origin in origins:
            parsed = urlparse(origin)
            if not parsed.scheme or not parsed.netloc:
                raise ValueError(
                    f"Invalid CORS origin '{origin}' in LS_ALLOWED_ORIGINS — "
                    "each origin must be a full URL like http://localhost:3000"
                )
        return origins

    @property
    def resolved_data_dir(self) -> Path:
        return DEFAULT_DATA_DIR

    @property
    def resolved_database_url(self) -> str:
        if self.database_url:
            return self.database_url
        DEFAULT_DATA_DIR.mkdir(parents=True, exist_ok=True)
        db_path = DEFAULT_DATA_DIR / DB_FILENAME
        legacy_path = DEFAULT_DATA_DIR / LEGACY_DB_FILENAME
        if not db_path.exists() and legacy_path.exists():
            legacy_path.rename(db_path)
        return f"sqlite:///{db_path}"

    @property
    def resolved_upload_dir(self) -> Path:
        d = Path(self.upload_dir) if self.upload_dir else (DEFAULT_DATA_DIR / "uploads")
        d.mkdir(parents=True, exist_ok=True)
        return d


@lru_cache
def get_settings() -> Settings:
    # Load from CWD .env if present (start.sh runs from backend/).
    return Settings(_env_file=os.environ.get("LS_ENV_FILE", ".env"))
