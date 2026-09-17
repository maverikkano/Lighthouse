from __future__ import annotations

from lighthouse.services.llm import LLMError

POLICY_TEXT = (
    "We collect your email address and device identifiers. "
    "We may share your information with third-party partners for marketing. "
    "You can request deletion of your account at any time."
)


def test_successful_flow_returns_contract_valid_findings(make_client):
    response_json = """
    {
      "findings": [
        {
          "category": "third_party_sharing",
          "quote": "We may share your information with third-party partners for marketing.",
          "severity": "high"
        },
        {
          "category": "data_collection",
          "quote": "We collect your email address and device identifiers.",
          "severity": "medium"
        }
      ]
    }
    """
    client, _ = make_client(response_json)

    response = client.post(
        "/api/analyze",
        json={"url": "https://example.com/privacy", "title": "Privacy", "text": POLICY_TEXT},
    )

    assert response.status_code == 200
    body = response.json()
    assert body["url"] == "https://example.com/privacy"
    assert body["cached"] is False
    assert body["risk_score"] == 35  # 25 (high) + 10 (medium)
    assert {f["category"] for f in body["findings"]} == {
        "data_collection",
        "third_party_sharing",
    }
    assert {f["severity"] for f in body["findings"]} == {"high", "medium"}


def test_offsets_point_into_the_text_sent_and_are_ordered(make_client):
    quote = "We may share your information with third-party partners for marketing."
    client, _ = make_client(
        '{"findings": [{"category": "third_party_sharing", "quote": "'
        + quote
        + '", "severity": "high"}]}'
    )

    body = client.post(
        "/api/analyze",
        json={"url": "https://example.com/p", "title": "t", "text": POLICY_TEXT},
    ).json()

    finding = body["findings"][0]
    assert finding["offset"] == POLICY_TEXT.index(quote)


def test_offsets_use_utf16_units_to_match_javascript(make_client):
    text = "Emoji \U0001f600 before the clause. We sell your data."
    client, _ = make_client(
        '{"findings": [{"category": "data_sale", '
        '"quote": "We sell your data.", "severity": "high"}]}'
    )

    body = client.post("/api/analyze", json={"url": "u", "title": "t", "text": text}).json()

    # The emoji is 2 UTF-16 code units, so the JavaScript index exceeds the Python index.
    assert text.index("We sell your data.") == 27
    assert body["findings"][0]["offset"] == 28


def test_malformed_model_output_returns_502(make_client):
    client, _ = make_client("not json at all")

    response = client.post(
        "/api/analyze", json={"url": "u", "title": "t", "text": POLICY_TEXT}
    )

    assert response.status_code == 502
    assert response.json()["error"] == "invalid_model_output"
    assert "findings" not in response.json()


def test_fenced_json_is_accepted(make_client):
    client, _ = make_client(
        '```json\n{"findings": [{"category": "other", "quote": "You can request deletion'
        ' of your account at any time.", "severity": "low"}]}\n```'
    )

    response = client.post(
        "/api/analyze", json={"url": "u", "title": "t", "text": POLICY_TEXT}
    )

    assert response.status_code == 200
    assert response.json()["findings"][0]["category"] == "other"


def test_invalid_findings_are_dropped_not_returned(make_client):
    response_json = """
    {
      "findings": [
        {"category": "not_a_category", "quote": "We collect your email address", "severity": "high"},
        {"category": "data_collection", "quote": "text that is not in the policy", "severity": "low"},
        {"category": "data_collection", "quote": "We collect your email address and device identifiers.", "severity": "medium"}
      ]
    }
    """
    client, _ = make_client(response_json)

    body = client.post(
        "/api/analyze", json={"url": "u", "title": "t", "text": POLICY_TEXT}
    ).json()

    assert len(body["findings"]) == 1
    assert body["findings"][0]["quote"] == "We collect your email address and device identifiers."


def test_same_quote_at_two_severities_keeps_one(make_client):
    quote = "You can request deletion of your account at any time."
    response_json = (
        '{"findings": ['
        f'{{"category": "user_rights", "quote": "{quote}", "severity": "high"}},'
        f'{{"category": "user_rights", "quote": "{quote}", "severity": "low"}}'
        "]}"
    )
    client, _ = make_client(response_json)

    body = client.post(
        "/api/analyze", json={"url": "u", "title": "t", "text": POLICY_TEXT}
    ).json()

    assert len(body["findings"]) == 1
    assert body["findings"][0]["severity"] == "high"


def test_provider_failure_returns_502(make_client):
    def boom() -> str:
        raise LLMError("model provider call failed")

    client, _ = make_client(boom)

    response = client.post(
        "/api/analyze", json={"url": "u", "title": "t", "text": POLICY_TEXT}
    )

    assert response.status_code == 502
    assert response.json()["error"] == "llm_error"


def test_empty_text_is_rejected_with_422(make_client):
    client, _ = make_client('{"findings": []}')

    response = client.post("/api/analyze", json={"url": "u", "title": "t", "text": "   "})

    assert response.status_code == 422


def test_missing_text_is_rejected_with_422(make_client):
    client, _ = make_client('{"findings": []}')

    response = client.post("/api/analyze", json={"url": "u", "title": "t"})

    assert response.status_code == 422
