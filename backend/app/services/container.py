"""Service container wiring for the API."""

from __future__ import annotations

from dataclasses import dataclass

from app.core.config import Settings
from app.services.analysis_service import AnalysisService
from app.services.history_store import AnalysisHistoryStore
from app.services.model_service import DistilBertModelService, Predictor


@dataclass(slots=True)
class Services:
    model_service: Predictor
    history_store: AnalysisHistoryStore
    analysis_service: AnalysisService


def build_services(
    settings: Settings,
    *,
    model_service: Predictor | None = None,
    history_store: AnalysisHistoryStore | None = None,
) -> Services:
    """Create the service graph with optional test overrides."""

    predictor: Predictor = model_service or DistilBertModelService(
        settings.model_dir,
        display_name=settings.model_display_name,
        device_preference=settings.model_device,
    )
    store = history_store or AnalysisHistoryStore(
        settings.history_path,
        max_items=settings.history_max_items,
    )
    analysis_service = AnalysisService(settings, predictor, store)
    return Services(
        model_service=predictor,
        history_store=store,
        analysis_service=analysis_service,
    )
