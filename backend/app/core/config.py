"""Application settings loaded from the environment, with production safety checks."""

from __future__ import annotations

from functools import lru_cache
from typing import Literal

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

DEV_SECRET = "dev-only-insecure-secret-key-change-me-0123456789"


class Settings(BaseSettings):
    """Environment-driven settings. Unsafe production configuration is rejected at startup."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore", case_sensitive=False)

    environment: Literal["development", "test", "staging", "production"] = "development"
    app_name: str = "OfferTrust"
    database_url: str = "sqlite:///./var/offertrust_dev.db"
    secret_key: str = DEV_SECRET
    frontend_origin: str = "http://localhost:3000"
    backend_url: str = "http://localhost:8000"
    redis_url: str | None = None

    # authentication
    auth_provider: Literal["local", "supabase"] = "local"
    jwt_algorithm: str = "HS256"
    jwt_issuer: str = "offertrust"
    jwt_audience: str = "offertrust-api"
    access_token_ttl_minutes: int = 60
    supabase_url: str | None = None
    supabase_anon_key: str | None = None
    supabase_service_role_key: str | None = None
    supabase_jwt_secret: str | None = None
    supabase_jwks_url: str | None = None
    allow_open_registration: bool = True

    # storage / uploads
    storage_backend: Literal["local"] = "local"
    storage_dir: str = "./var/storage"
    storage_bucket: str = "offer-documents"
    max_upload_bytes: int = 5 * 1024 * 1024
    max_pdf_pages: int = 20
    processing_timeout_seconds: float = 30.0
    processing_max_attempts: int = 3
    clamav_host: str | None = None
    clamav_port: int = 3310

    # AI
    ai_provider: str = "none"  # none | gemini | groq | grok | anthropic; anything else disables AI instead of crashing
    ai_provider_api_key: str | None = None
    ai_model: str = "claude-haiku-5-5"
    ai_timeout_seconds: float = 20.0

    # OCR
    ocr_enabled: bool = True
    ocr_min_confidence: float = 0.7

    # credentials
    credential_signing_key: str | None = None
    credential_key_id: str = "otk-dev-1"
    credential_key_dir: str = "./var/keys"
    credential_retired_public_keys: str = "{}"
    revoked_key_ids: str = ""
    credential_ttl_days: int = 365
    organization_verification_ttl_days: int = 365

    # duplicate / similarity thresholds (configurable)
    similarity_likely_same: float = 0.95
    similarity_similar_template: float = 0.80
    common_template_min_orgs_docs: int = 3

    # rate limits: "<count>/<seconds>"
    rate_limit_enabled: bool = True
    rl_login: str = "10/300"
    rl_register: str = "10/3600"
    rl_upload: str = "10/3600"
    rl_verify: str = "60/60"
    rl_public: str = "60/60"
    rl_scam_check: str = "10/600"
    rl_consent_request: str = "20/86400"
    rl_fraud_report: str = "5/86400"
    rl_default: str = "600/60"
    rl_assistant: str = "30/300"
    assistant_max_message_chars: int = 1000
    assistant_max_history_turns: int = 10
    assistant_max_rounds: int = 4

    enable_demo_data: bool = False
    registry_api_url: str | None = (
        None  # optional external company-registry lookup (see integrations/company_verification/registry.py)
    )
    registry_api_key: str | None = None
    directory_min_group: int = 2  # verified-offer directory entries below this size are hidden
    directory_comp_min_samples: int = 5
    enable_docs: bool | None = None  # default: on outside production; set true to expose Swagger on a demo deploy

    @field_validator("ai_provider", mode="before")
    @classmethod
    def _normalize_ai_provider(cls, v: object) -> str:
        """A typo or an unsupported value must never stop the API from starting: AI is optional, so fall back to 'none'."""
        value = str(v or "none").strip().lower()
        return value if value in {"none", "gemini", "groq", "grok", "anthropic"} else "none"

    @field_validator("database_url")
    @classmethod
    def _normalize_db_url(cls, v: str) -> str:
        """Render/Heroku hand out postgres:// or postgresql://; SQLAlchemy needs the psycopg driver name."""
        for prefix in ("postgres://", "postgresql://"):
            if v.startswith(prefix):
                return "postgresql+psycopg://" + v[len(prefix) :]
        return v

    @property
    def docs_enabled(self) -> bool:
        """Whether the interactive API docs are served."""
        return self.enable_docs if self.enable_docs is not None else not self.is_production

    @property
    def is_production(self) -> bool:
        """True when running with ENVIRONMENT=production."""
        return self.environment == "production"

    @property
    def cors_origins(self) -> list[str]:
        """Allowed browser origins, parsed from the comma-separated setting."""
        return [o.strip() for o in self.frontend_origin.split(",") if o.strip()]

    def validate_for_runtime(self) -> None:
        """Fail fast on unsafe production configuration."""
        if self.environment in ("production", "staging"):
            problems = []
            if self.secret_key == DEV_SECRET or len(self.secret_key) < 32:
                problems.append("SECRET_KEY must be set to a random value of >= 32 chars")
            if not self.credential_signing_key:
                problems.append("CREDENTIAL_SIGNING_KEY must be provided (no on-disk dev keys)")
            if self.enable_demo_data:
                problems.append("ENABLE_DEMO_DATA must be false")
            if self.auth_provider == "supabase" and not (self.supabase_jwt_secret or self.supabase_jwks_url):
                problems.append("Supabase auth needs SUPABASE_JWT_SECRET or SUPABASE_JWKS_URL")
            if problems:
                raise RuntimeError("Unsafe configuration: " + "; ".join(problems))


@lru_cache
def get_settings() -> Settings:
    """The cached settings instance."""
    return Settings()


def reset_settings_cache() -> None:
    """Drop the cached settings (used by tests after changing the environment)."""
    get_settings.cache_clear()
