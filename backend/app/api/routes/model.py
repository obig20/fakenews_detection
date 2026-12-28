"""Model status endpoint."""

from fastapi import APIRouter, Request

from app.models.schemas import ModelStatusResponse, ModelTechnicalInfo

router = APIRouter(tags=["model"])


@router.get(
    "/model",
    response_model=ModelStatusResponse,
    summary="Inspect the loaded DistilBERT classifier",
)
def get_model(request: Request) -> ModelStatusResponse:
    status = request.app.state.services.model_service.get_status()
    technical = ModelTechnicalInfo(**status.technical) if status.technical else None
    return ModelStatusResponse(
        status="available" if status.available else "unavailable",
        available=status.available,
        loaded=status.loaded,
        name=status.name,
        architecture=status.architecture,
        labels=status.labels,
        max_sequence_length=status.max_sequence_length,
        device=status.device,
        parameter_count=status.parameter_count,
        detail=status.detail,
        error=status.error,
        source=status.source,
        technical=technical,
    )
