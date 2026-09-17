"""Risk scoring.

Computed in backend code from severity counts. Never produced by the model.
"""

from __future__ import annotations

from collections.abc import Iterable

from ..models.schemas import Finding, Severity

SEVERITY_WEIGHTS: dict[Severity, int] = {
    Severity.HIGH: 25,
    Severity.MEDIUM: 10,
    Severity.LOW: 3,
}

MAX_RISK_SCORE = 100


def compute_risk_score(findings: Iterable[Finding]) -> int:
    """Sum severity weights and cap at 100.

    Deterministic: the same severity counts always yield the same score.
    """

    total = sum(SEVERITY_WEIGHTS[finding.severity] for finding in findings)
    return min(total, MAX_RISK_SCORE)
