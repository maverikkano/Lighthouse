"""Analysis pipeline: chunk -> model call -> validate -> aggregate -> score.

The model never supplies offsets or the risk score. For each chunk we locate
each quote in that chunk and translate the offset to an absolute index into the
full text (UTF-16 code units, to match JavaScript). Aggregation then dedupes
across chunks and the risk score is computed from the final counts.
"""

from __future__ import annotations

import json
import logging
from datetime import datetime, timezone

from ..models.schemas import AnalyzeRequest, AnalyzeResponse, Category, Finding, Severity
from .chunking import chunk_text, count_tokens
from .llm import LLMClient
from .prompts import SYSTEM_PROMPT, build_user_prompt
from .risk import compute_risk_score

logger = logging.getLogger("lighthouse.analysis")


class LLMOutputError(RuntimeError):
    """The model did not return usable findings."""


def utf16_offset(text: str, index: int) -> int:
    """Convert a Python (code-point) index to a UTF-16 code-unit index.

    The extension holds the same string in JavaScript, where string indices are
    UTF-16 code units. Converting here keeps offsets resolvable on both sides.
    """

    return len(text[:index].encode("utf-16-le")) // 2


def _strip_code_fences(raw: str) -> str:
    stripped = raw.strip()
    if not stripped.startswith("```"):
        return stripped
    lines = stripped.splitlines()
    if lines and lines[0].startswith("```"):
        lines = lines[1:]
    if lines and lines[-1].strip() == "```":
        lines = lines[:-1]
    return "\n".join(lines).strip()


def _candidate_findings(payload: object) -> list[dict]:
    if isinstance(payload, dict):
        findings = payload.get("findings")
    elif isinstance(payload, list):
        findings = payload
    else:
        findings = None
    if not isinstance(findings, list):
        raise LLMOutputError("model output did not contain a findings list")
    return [item for item in findings if isinstance(item, dict)]


def parse_findings(raw: str, text: str, base_utf16: int = 0) -> list[Finding]:
    """Validate one model response against one chunk of text.

    Findings whose quote cannot be found verbatim in ``text`` are dropped, as
    are invalid categories and severities. ``base_utf16`` is the UTF-16 offset
    of this chunk inside the full text, added to every local offset.
    """

    try:
        payload = json.loads(_strip_code_fences(raw))
    except json.JSONDecodeError as exc:
        raise LLMOutputError("model returned invalid JSON") from exc

    candidates = _candidate_findings(payload)
    selected: list[Finding] = []
    dropped = 0

    for item in candidates:
        try:
            category = Category(item["category"])
            severity = Severity(item["severity"])
        except (KeyError, ValueError):
            dropped += 1
            continue

        quote = item.get("quote")
        if not isinstance(quote, str) or not quote:
            dropped += 1
            continue

        index = text.find(quote)
        if index < 0:
            dropped += 1
            continue

        selected.append(
            Finding(
                category=category,
                quote=quote,
                offset=base_utf16 + utf16_offset(text, index),
                severity=severity,
            )
        )

    if dropped:
        logger.info("dropped %d invalid findings", dropped)

    return selected


def aggregate_findings(findings: list[Finding]) -> list[Finding]:
    """Dedupe across chunks by category and quote, deterministically.

    A quote that appears at two severities is a bug: the first wins and later
    conflicting entries are dropped rather than surfaced.
    """

    selected: list[Finding] = []
    seen: set[tuple[str, str]] = set()
    severity_by_quote: dict[str, Severity] = {}

    for finding in findings:
        existing = severity_by_quote.get(finding.quote)
        if existing is not None and existing != finding.severity:
            continue

        key = (finding.category.value, finding.quote)
        if key in seen:
            continue

        seen.add(key)
        severity_by_quote.setdefault(finding.quote, finding.severity)
        selected.append(finding)

    selected.sort(key=lambda finding: (finding.offset, finding.category.value))
    return selected


def analyze(request: AnalyzeRequest, llm: LLMClient, token_target: int = 6000) -> AnalyzeResponse:
    chunks = chunk_text(request.text, token_target, counter=count_tokens)
    if not chunks:
        raise LLMOutputError("nothing to analyze")

    collected: list[Finding] = []
    for chunk in chunks:
        raw = llm.complete(system=SYSTEM_PROMPT, user=build_user_prompt(chunk.text))
        collected.extend(parse_findings(raw, chunk.text, utf16_offset(request.text, chunk.start)))

    findings = aggregate_findings(collected)
    return AnalyzeResponse(
        url=request.url,
        analyzed_at=datetime.now(timezone.utc),
        cached=False,
        risk_score=compute_risk_score(findings),
        findings=findings,
    )
