"""FastAPI application entrypoint."""

from __future__ import annotations

import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import Settings, get_settings
from .routers.analyze import router as analyze_router
from .services.llm import LLMClient, LiteLLMClient


def create_app(
    settings: Settings | None = None,
    llm_client: LLMClient | None = None,
) -> FastAPI:
    settings = settings or get_settings()

    logging.basicConfig(level=settings.log_level.upper())
    logger = logging.getLogger("lighthouse")
    # Startup line carries configuration only, never policy text.
    logger.info("lighthouse backend starting with model %s", settings.llm_model)

    app = FastAPI(title="Lighthouse", version="0.1.0")
    app.state.settings = settings
    app.state.llm_client = llm_client or LiteLLMClient(settings)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_allow_origins,
        allow_methods=["POST", "GET"],
        allow_headers=["*"],
    )

    app.include_router(analyze_router)

    @app.get("/health")
    def health() -> dict[str, str]:
        return {"status": "ok"}

    return app


app = create_app()


def run() -> None:  # pragma: no cover - process entrypoint
    import uvicorn

    uvicorn.run("lighthouse.main:app", host="127.0.0.1", port=8000)
