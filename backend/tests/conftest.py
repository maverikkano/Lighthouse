from __future__ import annotations

from collections.abc import Callable

import pytest
from fastapi.testclient import TestClient

from lighthouse.config import Settings
from lighthouse.main import create_app


class FakeLLM:
    """Deterministic stand-in for a provider call."""

    def __init__(self, response: str | Callable[[], str]) -> None:
        self._response = response
        self.calls: list[tuple[str, str]] = []

    def complete(self, *, system: str, user: str) -> str:
        self.calls.append((system, user))
        if callable(self._response):
            return self._response()
        return self._response


@pytest.fixture
def settings() -> Settings:
    return Settings(
        llm_model="groq/llama-3.3-70b",
        llm_api_key=None,
        cors_allow_origins=["*"],
    )


@pytest.fixture
def make_client(settings: Settings):
    def _make(response: str | Callable[[], str]) -> tuple[TestClient, FakeLLM]:
        llm = FakeLLM(response)
        app = create_app(settings=settings, llm_client=llm)
        return TestClient(app), llm

    return _make
