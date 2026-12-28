"""Analysis and history routes."""

from typing import Annotated, Literal

from fastapi import APIRouter, Path, Query, Request

from app.core.errors import AppError
from app.models.schemas import (
    AnalysisListResponse,
    AnalysisResponse,
    AnalysisSummary,
    AnalyzeRequest,
    ErrorResponse,
)

router = APIRouter(tags=["analyses"])

ERROR_RESPONSES = {
    422: {"model": ErrorResponse, "description": "Invalid input"},
    413: {"model": ErrorResponse, "description": "Request body too large"},
    500: {"model": ErrorResponse, "description": "Inference or storage failure"},
    503: {"model": ErrorResponse, "description": "Model unavailable"},
}


@router.post(
    "/analyze",
    response_model=AnalysisResponse,
    summary="Classify a headline and article with DistilBERT",
    responses=ERROR_RESPONSES,
)
def analyze(payload: AnalyzeRequest, request: Request) -> AnalysisResponse:
    services = request.app.state.services
    return services.analysis_service.analyze(
        headline=payload.headline,
        article=payload.article,
    )


@router.get(
    "/analyses",
    response_model=AnalysisListResponse,
    summary="List stored analyses with search, filter, and pagination",
)
def list_analyses(
    request: Request,
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
    q: Annotated[str | None, Query(max_length=200)] = None,
    label: Literal["fake", "real"] | None = None,
) -> AnalysisListResponse:
    store = request.app.state.services.history_store
    records, total = store.list(limit=limit, offset=offset, query=q, label=label)
    return AnalysisListResponse(
        items=[AnalysisSummary.from_analysis(record) for record in records],
        total=total,
        limit=limit,
        offset=offset,
        label_counts=store.label_counts(),
    )


@router.get(
    "/analyses/{analysis_id}",
    response_model=AnalysisResponse,
    summary="Get one stored analysis by ID",
    responses={404: {"model": ErrorResponse, "description": "Analysis not found"}},
)
def get_analysis(
    request: Request,
    analysis_id: Annotated[str, Path(min_length=1, max_length=80)],
) -> AnalysisResponse:
    store = request.app.state.services.history_store
    record = store.get(analysis_id)
    if record is None:
        raise AppError(
            f"Analysis {analysis_id!r} was not found.",
            status_code=404,
            code="analysis_not_found",
        )
    return record
