"""LLM access.

Only this module talks to a provider. It is injected into the router so tests
can substitute a fake without a network call.
"""

from __future__ import annotations

from typing import Protocol

from ..config import Settings


class LLMClient(Protocol):
    """Minimal provider interface."""

    def complete(self, *, system: str, user: str) -> str:
        """Return the raw model response text."""
        ...


class LLMError(RuntimeError):
    """Raised when the provider call fails."""


class LiteLLMClient:
    """Provider access via litellm. One provider, key server-side."""

    def __init__(self, settings: Settings) -> None:
        self._model = settings.llm_model
        self._api_key = settings.llm_api_key

    def complete(self, *, system: str, user: str) -> str:
        import litellm

        try:
            response = litellm.completion(
                model=self._model,
                api_key=self._api_key,
                messages=[
                    {"role": "system", "content": system},
                    {"role": "user", "content": user},
                ],
                temperature=0,
            )
        except Exception as exc:  # pragma: no cover - provider-specific errors
            # Never include request/response bodies: they carry policy text.
            raise LLMError("model provider call failed") from exc

        return response.choices[0].message.content or ""
