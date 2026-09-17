from __future__ import annotations

from lighthouse.models.schemas import Category, Finding, Severity
from lighthouse.services.risk import compute_risk_score


def finding(severity: Severity) -> Finding:
    return Finding(category=Category.OTHER, quote="q", offset=0, severity=severity)


def test_no_findings_scores_zero():
    assert compute_risk_score([]) == 0


def test_score_is_deterministic_under_reordering():
    findings = [finding(Severity.HIGH), finding(Severity.LOW), finding(Severity.MEDIUM)]
    assert compute_risk_score(findings) == compute_risk_score(list(reversed(findings)))


def test_score_uses_severity_counts():
    assert compute_risk_score([finding(Severity.MEDIUM), finding(Severity.MEDIUM)]) == 20


def test_score_is_capped_at_100():
    assert compute_risk_score([finding(Severity.HIGH)] * 10) == 100
