from __future__ import annotations

import logging

from lighthouse.services.llm import LLMError

SECRET = "ZEBRAquarantine42"
TEXT = f"This policy mentions {SECRET} and other personal data handling. We sell your data."


def _assert_absent(caplog) -> None:
    for record in caplog.records:
        rendered = record.getMessage()
        assert SECRET not in rendered
        assert SECRET not in str(record.args)


def test_policy_text_is_not_logged_on_success(make_client, caplog):
    caplog.set_level(logging.DEBUG, logger=None)
    client, _ = make_client(
        '{"findings": [{"category": "data_sale", "quote": "We sell your data.", "severity": "high"}]}'
    )

    response = client.post("/api/analyze", json={"url": "u", "title": "t", "text": TEXT})

    assert response.status_code == 200
    _assert_absent(caplog)


def test_policy_text_is_not_logged_on_provider_failure(make_client, caplog):
    caplog.set_level(logging.DEBUG, logger=None)

    def boom() -> str:
        raise LLMError("failed")

    client, _ = make_client(boom)

    response = client.post("/api/analyze", json={"url": "u", "title": "t", "text": TEXT})

    assert response.status_code == 502
    _assert_absent(caplog)


def test_policy_text_is_not_logged_on_invalid_model_output(make_client, caplog):
    caplog.set_level(logging.DEBUG, logger=None)
    client, _ = make_client("not json")

    response = client.post("/api/analyze", json={"url": "u", "title": "t", "text": TEXT})

    assert response.status_code == 502
    _assert_absent(caplog)
