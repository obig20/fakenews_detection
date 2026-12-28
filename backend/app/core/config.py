"""Environment-driven configuration for the FakeGuard API."""

from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

WORKSPACE_ROOT = Path(__file__).resolve().parents[3]
DEFAULT_MODEL_DIR = WORKSPACE_ROOT / "saved_fake_news_model"


class Settings(BaseSettings):
    """Runtime settings loaded from environment variables and an optional .env file."""

    model_config = SettingsConfigDict(
        env_file=WORKSPACE_ROOT / ".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    app_name: str = "FakeGuard"
    app_env: Literal["development", "test", "production"] = "development"
    app_host: str = "127.0.0.1"
    app_port: int = Field(default=8000, ge=1, le=65535)
    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"] = "INFO"

    cors_origins: str = (
        "http://localhost:5173,http://127.0.0.1:5173,"
        "http://localhost:4173,http://127.0.0.1:4173"
    )

    model_dir: Path = DEFAULT_MODEL_DIR
    model_display_name: str = "FakeGuard DistilBERT Classifier"
    model_device: Literal["auto", "cpu", "cuda"] = "auto"

    max_request_bytes: int = Field(default=1_048_576, ge=1)
    max_headline_chars: int = Field(default=500, ge=1)
    max_article_chars: int = Field(default=50_000, ge=1)
    low_confidence_threshold: float = Field(default=0.65, gt=0.5, lt=1.0)

    history_path: Path = WORKSPACE_ROOT / "data" / "analyses.json"
    history_max_items: int = Field(default=1_000, ge=1)

    @field_validator("log_level", mode="before")
    @classmethod
    def normalize_log_level(cls, value: object) -> str:
        return str(value).upper()

    @field_validator("model_dir", "history_path", mode="after")
    @classmethod
    def resolve_relative_path(cls, value: Path) -> Path:
        if value.is_absolute():
            return value
        return (WORKSPACE_ROOT / value).resolve()

    @property
    def cors_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings."""

    return Settings()
