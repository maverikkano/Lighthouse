"""The output contract.

Findings, not prose. Every field here is part of the public contract described
in ``PROJECT.md`` and must not drift.
"""

from __future__ import annotations

from datetime import datetime
from enum import Enum

from pydantic import BaseModel, Field, field_validator


class Category(str, Enum):
    """Fixed category enum. Never free text."""

    DATA_COLLECTION = "data_collection"
    THIRD_PARTY_SHARING = "third_party_sharing"
    DATA_SALE = "data_sale"
    TRACKING = "tracking"
    RETENTION = "retention"
    USER_RIGHTS = "user_rights"
    SECURITY = "security"
    BIOMETRIC = "biometric"
    CHILDREN = "children"
    ARBITRATION = "arbitration"
    UNILATERAL_CHANGES = "unilateral_changes"
    OTHER = "other"


class Severity(str, Enum):
    HIGH = "high"
    MEDIUM = "medium"
    LOW = "low"


class AnalyzeRequest(BaseModel):
    url: str
    title: str = ""
    text: str = Field(min_length=1)

    @field_validator("text")
    @classmethod
    def text_must_have_content(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("text must contain at least one non-whitespace character")
        return value


class Finding(BaseModel):
    category: Category
    quote: str = Field(min_length=1)
    offset: int = Field(ge=0)
    severity: Severity


class AnalyzeResponse(BaseModel):
    url: str
    analyzed_at: datetime
    cached: bool = False
    risk_score: int = Field(ge=0, le=100)
    findings: list[Finding]


class ErrorResponse(BaseModel):
    error: str
    detail: str = ""
