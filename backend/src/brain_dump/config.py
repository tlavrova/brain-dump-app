"""Settings, read from the environment (and a local .env file in development)."""

from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    env: Literal["dev", "prod"] = "prod"
    database_url: str = "postgresql+asyncpg://brain:brain@localhost:5432/brain"
    # Public address of the app, used to build sign-in links.
    app_url: str = "http://localhost:5173"
    # Comma-separated. Only these emails can sign in; sign-up is closed.
    allowed_emails: str = ""

    login_token_minutes: int = 15
    login_requests_per_window: int = 5
    session_days: int = 30
    cookie_secure: bool = True

    email_backend: Literal["smtp", "console"] = "smtp"
    smtp_host: str = "localhost"
    smtp_port: int = 1025
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_starttls: bool = False
    smtp_from: str = "Brain Dump <no-reply@localhost>"

    # Built frontend (frontend/dist). Served from / when set.
    static_dir: Path | None = None

    @property
    def allowed_email_set(self) -> frozenset[str]:
        return frozenset(e.strip().lower() for e in self.allowed_emails.split(",") if e.strip())

    @model_validator(mode="after")
    def _safe_in_prod(self) -> "Settings":
        if self.env == "prod":
            if self.email_backend == "console":
                raise ValueError("EMAIL_BACKEND=console prints sign-in links; dev only")
            if not self.cookie_secure:
                raise ValueError("COOKIE_SECURE must be true in prod")
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()
