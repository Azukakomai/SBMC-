"""Application configuration (pydantic-settings style, env-driven).

Kept dependency-light: reads environment variables with sane defaults. In cloud,
provide secrets via the platform secrets manager. SECRET_KEY has no safe default
in non-development environments.
"""
from __future__ import annotations

import os
from functools import lru_cache


def _bool(name: str, default: bool) -> bool:
    v = os.getenv(name)
    if v is None:
        return default
    return v.strip().lower() in ("1", "true", "yes", "on")


class Settings:
    # App
    app_name: str = os.getenv("APP_NAME", "DapurPresisi")
    env: str = os.getenv("ENV", "development")
    debug: bool = _bool("DEBUG", False)

    # Security
    secret_key: str = os.getenv("SECRET_KEY", "dev-insecure-secret-change-me")
    jwt_algorithm: str = os.getenv("JWT_ALGORITHM", "HS256")
    access_token_expire_minutes: int = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "720"))
    cors_origins: list[str] = [o.strip() for o in os.getenv("CORS_ORIGINS", "*").split(",") if o.strip()]

    # Database
    database_url: str = os.getenv("DATABASE_URL", "sqlite:///./dapurpresisi.db")

    # ML
    model_dir: str = os.getenv("MODEL_DIR", "./data/models")
    min_train_samples: int = int(os.getenv("MIN_TRAIN_SAMPLES", "30"))
    comparable_weeks: int = int(os.getenv("COMPARABLE_WEEKS", "4"))
    backtest_days: int = int(os.getenv("BACKTEST_DAYS", "14"))
    ml_min_improvement: float = float(os.getenv("ML_MIN_IMPROVEMENT", "0.02"))

    # Trends
    trends_enabled: bool = _bool("TRENDS_ENABLED", True)
    trends_geo: str = os.getenv("TRENDS_GEO", "ID")
    trends_hl: str = os.getenv("TRENDS_HL", "id-ID")
    trends_timeframe: str = os.getenv("TRENDS_TIMEFRAME", "today 3-m")
    trends_window_days: int = int(os.getenv("TRENDS_WINDOW_DAYS", "28"))
    trend_cache_ttl_hours: int = int(os.getenv("TREND_CACHE_TTL_HOURS", "12"))
    # optional social keys (scraping still attempted without them; official APIs preferred)
    mastodon_instance: str = os.getenv("MASTODON_INSTANCE", "https://mastodon.social")
    reddit_client_id: str | None = os.getenv("REDDIT_CLIENT_ID")
    reddit_client_secret: str | None = os.getenv("REDDIT_CLIENT_SECRET")
    reddit_user_agent: str = os.getenv("REDDIT_USER_AGENT", "DapurPresisi/1.0 (kitchen analytics)")
    bluesky_identifier: str | None = os.getenv("BLUESKY_IDENTIFIER")
    bluesky_app_password: str | None = os.getenv("BLUESKY_APP_PASSWORD")
    http_timeout_seconds: float = float(os.getenv("HTTP_TIMEOUT_SECONDS", "20"))

    # Scheduler
    scheduler_enabled: bool = _bool("SCHEDULER_ENABLED", False)

    def validate(self) -> None:
        if self.env != "development" and self.secret_key == "dev-insecure-secret-change-me":
            raise RuntimeError("SECRET_KEY must be set in non-development environments")

    @property
    def is_sqlite(self) -> bool:
        return self.database_url.startswith("sqlite")


@lru_cache
def get_settings() -> Settings:
    s = Settings()
    s.validate()
    return s
