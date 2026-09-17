"""Application settings, loaded from the environment and ``.env``."""

from __future__ import annotations

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime configuration.

    Secrets live in ``.env`` and are never logged.
    """

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    llm_model: str = "groq/llama-3.3-70b"
    llm_api_key: str | None = None
    # Set for an OpenAI-compatible gateway; the model prefix is then ignored and
    # the request is routed as openai/<model> to this base URL.
    llm_api_base: str | None = None
    database_url: str = "sqlite:///./lighthouse.db"
    cors_allow_origins: list[str] = ["*"]
    log_level: str = "info"

    # Chunking target, in tokens. Used once long policies are split (later slice).
    chunk_token_target: int = 6000


@lru_cache
def get_settings() -> Settings:
    return Settings()
