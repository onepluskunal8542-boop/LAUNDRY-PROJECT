"""Centralised runtime configuration loaded from environment variables."""
from functools import lru_cache
from typing import Literal

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore", case_sensitive=False)

    app_name: str = "LaundryDesk API"
    environment: Literal["development", "staging", "production"] = "development"
    log_level: str = "INFO"

    supabase_url: str = ""
    supabase_jwt_secret: str = ""
    supabase_jwt_audience: str = "authenticated"
    # Server-side only. Enables the supported Supabase Admin API path for provisioning.
    # It is never sent to the app and never embedded in the APK.
    supabase_service_role_key: str = ""

    database_url: str = ""
    allowed_origins: str = "http://localhost:8081"
    allowed_origin_regex: str = ""
    rate_limit_per_minute: int = Field(default=120, ge=1, le=10000)
    request_timeout_seconds: int = Field(default=15, ge=1, le=120)

    @field_validator("supabase_url")
    @classmethod
    def validate_supabase_url(cls, value: str) -> str:
        value = value.strip().rstrip("/")
        if value and not value.startswith("https://"):
            raise ValueError("SUPABASE_URL must use HTTPS")
        return value

    @property
    def cors_origins(self) -> list[str]:
        return [o.strip() for o in self.allowed_origins.split(",") if o.strip()]

    @property
    def jwks_url(self) -> str:
        return f"{self.supabase_url}/auth/v1/.well-known/jwks.json"

    @property
    def jwt_issuer(self) -> str:
        return f"{self.supabase_url}/auth/v1"

    @property
    def is_production(self) -> bool:
        return self.environment == "production"


@lru_cache
def get_settings() -> Settings:
    return Settings()
