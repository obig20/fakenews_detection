"""Health endpoint."""

from datetime import UTC, datetime

from fastapi import APIRouter, Request

from app import __version__
from app.models.schemas import HealthResponse

router = APIRouter(tags=["system"])


@router.get(
    "/health",
    response_model=HealthResponse,
    summary="Check API and model availability",
)
def health(request: Request) -> HealthResponse:
    settings = request.app.state.settings
    services = request.app.state.services
    model_status = services.model_service.get_status()
    return HealthResponse(
        status="ok" if model_status.available else "degraded",
        service=settings.app_name,
        version=__version__,
        model_available=model_status.available,
        timestamp=datetime.now(UTC),
    )
