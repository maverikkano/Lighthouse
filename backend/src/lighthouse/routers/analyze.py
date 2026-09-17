"""The analyze endpoint. Findings, not prose."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Request
from fastapi.responses import JSONResponse

from ..models.schemas import AnalyzeRequest, AnalyzeResponse
from ..services import analysis
from ..services.llm import LLMClient, LLMError

router = APIRouter(prefix="/api", tags=["analyze"])


def get_llm_client(request: Request) -> LLMClient:
    """Injected from ``app.state`` so tests can substitute a fake."""

    return request.app.state.llm_client


def get_token_target(request: Request) -> int:
    return request.app.state.settings.chunk_token_target


@router.post("/analyze", response_model=AnalyzeResponse)
def analyze_policy(
    payload: AnalyzeRequest,
    llm: LLMClient = Depends(get_llm_client),
    token_target: int = Depends(get_token_target),
) -> AnalyzeResponse | JSONResponse:
    try:
        return analysis.analyze(payload, llm, token_target=token_target)
    except LLMError:
        return JSONResponse(
            status_code=502,
            content={"error": "llm_error", "detail": "the model provider call failed"},
        )
    except analysis.LLMOutputError:
        return JSONResponse(
            status_code=502,
            content={
                "error": "invalid_model_output",
                "detail": "the model did not return usable findings",
            },
        )
