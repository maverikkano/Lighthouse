from __future__ import annotations

import sys
from types import SimpleNamespace

from lighthouse.config import Settings
from lighthouse.services.llm import LiteLLMClient


def test_keeps_provider_prefix_without_a_base_url():
    client = LiteLLMClient(Settings(llm_model="groq/llama-3.3-70b", llm_api_base=None))

    assert client._request_kwargs() == {"model": "groq/llama-3.3-70b"}


def test_routes_through_an_openai_compatible_gateway():
    client = LiteLLMClient(
        Settings(
            llm_model="deepseek/deepseek-v4.1-flash",
            llm_api_base="https://api.example.test/provider/v1",
        )
    )

    assert client._request_kwargs() == {
        "model": "deepseek/deepseek-v4.1-flash",
        "api_base": "https://api.example.test/provider/v1",
        "custom_llm_provider": "openai",
    }


def test_complete_passes_base_url_and_key_to_litellm(monkeypatch):
    captured: dict = {}

    def completion(**kwargs):
        captured.update(kwargs)
        message = SimpleNamespace(content='{"findings": []}')
        return SimpleNamespace(choices=[SimpleNamespace(message=message)])

    monkeypatch.setitem(sys.modules, "litellm", SimpleNamespace(completion=completion))

    client = LiteLLMClient(
        Settings(
            llm_model="deepseek/deepseek-v4.1-flash",
            llm_api_base="https://api.example.test/provider/v1",
            llm_api_key="test-key",
        )
    )

    assert client.complete(system="s", user="u") == '{"findings": []}'
    assert captured["api_base"] == "https://api.example.test/provider/v1"
    assert captured["custom_llm_provider"] == "openai"
    assert captured["model"] == "deepseek/deepseek-v4.1-flash"
    assert captured["api_key"] == "test-key"
    assert captured["temperature"] == 0
