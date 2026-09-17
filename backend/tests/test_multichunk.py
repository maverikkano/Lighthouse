from __future__ import annotations

import json

from fastapi.testclient import TestClient

from lighthouse.config import Settings
from lighthouse.main import create_app
from lighthouse.models.schemas import Category, Finding, Severity
from lighthouse.services.analysis import aggregate_findings, utf16_offset
from lighthouse.services.llm import LLMError

QUOTE_ONE = "We may share your information with third-party partners for marketing purposes."
QUOTE_TWO = "We retain your data indefinitely for business purposes."


def filler(seed: str, words: int) -> str:
    return " ".join(f"{seed}word{i}" for i in range(words))


TEXT = (
    "PRIVACY POLICY\n"
    f"{filler('alpha', 220)}\n"
    f"{QUOTE_ONE}\n"
    "\n"
    "DATA RETENTION\n"
    f"{filler('beta', 220)}\n"
    f"{QUOTE_TWO}\n"
)


class ContentAwareLLM:
    """Returns findings for whichever known quotes appear in the prompt."""

    def __init__(self, fail_on_call: int | None = None) -> None:
        self._fail_on_call = fail_on_call
        self.calls = 0

    def complete(self, *, system: str, user: str) -> str:
        self.calls += 1
        if self._fail_on_call is not None and self.calls == self._fail_on_call:
            raise LLMError("provider failed")

        pairs: list[tuple[str, str]] = []
        if QUOTE_ONE in user:
            pairs.append(("third_party_sharing", QUOTE_ONE))
        if QUOTE_TWO in user:
            pairs.append(("retention", QUOTE_TWO))
        return json.dumps(
            {
                "findings": [
                    {"category": category, "quote": quote, "severity": "high"}
                    for category, quote in pairs
                ]
            }
        )


def make_client(target: int, llm: ContentAwareLLM) -> TestClient:
    settings = Settings(llm_model="groq/llama-3.3-70b", chunk_token_target=target)
    return TestClient(create_app(settings=settings, llm_client=llm))


def test_long_policy_is_split_and_offsets_are_absolute():
    llm = ContentAwareLLM()
    client = make_client(100, llm)

    body = client.post("/api/analyze", json={"url": "u", "title": "t", "text": TEXT}).json()

    assert llm.calls >= 2, "expected the policy to be split across chunks"
    offsets = {finding["quote"]: finding["offset"] for finding in body["findings"]}
    assert offsets[QUOTE_ONE] == utf16_offset(TEXT, TEXT.index(QUOTE_ONE))
    assert offsets[QUOTE_TWO] == utf16_offset(TEXT, TEXT.index(QUOTE_TWO))


def test_duplicate_quote_across_chunks_is_deduplicated():
    llm = ContentAwareLLM()
    client = make_client(100, llm)

    body = client.post("/api/analyze", json={"url": "u", "title": "t", "text": TEXT}).json()

    assert llm.calls >= 2
    for quote in (QUOTE_ONE, QUOTE_TWO):
        assert len([f for f in body["findings"] if f["quote"] == quote]) == 1
    assert body["risk_score"] == 50


def test_unicode_offsets_are_utf16_across_chunks():
    text = (
        "PRIVACY POLICY\n"
        f"Emoji \U0001f600 {filler('alpha', 220)}\n"
        f"{QUOTE_ONE}\n"
        "\n"
        "DATA RETENTION\n"
        f"{filler('beta', 220)}\n"
        f"{QUOTE_TWO}\n"
    )
    llm = ContentAwareLLM()
    client = make_client(100, llm)

    body = client.post("/api/analyze", json={"url": "u", "title": "t", "text": text}).json()

    offsets = {finding["quote"]: finding["offset"] for finding in body["findings"]}
    assert offsets[QUOTE_ONE] == utf16_offset(text, text.index(QUOTE_ONE))
    assert offsets[QUOTE_ONE] > text.index(QUOTE_ONE)  # the emoji widens the JS offset
    assert offsets[QUOTE_TWO] == utf16_offset(text, text.index(QUOTE_TWO))


def test_failed_chunk_analysis_surfaces_as_502():
    llm = ContentAwareLLM(fail_on_call=2)
    client = make_client(100, llm)

    response = client.post("/api/analyze", json={"url": "u", "title": "t", "text": TEXT})

    assert llm.calls >= 2
    assert response.status_code == 502
    assert response.json()["error"] == "llm_error"


def test_aggregate_dedupes_and_resolves_severity_conflicts():
    same = Finding(
        category=Category.RETENTION, quote=QUOTE_TWO, offset=10, severity=Severity.HIGH
    )
    duplicate = Finding(
        category=Category.RETENTION, quote=QUOTE_TWO, offset=10, severity=Severity.LOW
    )
    other = Finding(
        category=Category.DATA_SALE, quote=QUOTE_ONE, offset=5, severity=Severity.MEDIUM
    )

    result = aggregate_findings([same, duplicate, other])

    assert len(result) == 2
    assert result[0].quote == QUOTE_ONE  # ordered by offset
    assert result[1].severity is Severity.HIGH
