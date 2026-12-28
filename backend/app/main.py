"""FastAPI application factory and default ASGI application."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app import __version__
from app.api.routes.analyses import router as analyses_router
from app.api.routes.health import router as health_router
from app.api.routes.model import router as model_router
from app.core.config import Settings, get_settings
from app.core.errors import register_exception_handlers
from app.core.logging import configure_logging
from app.core.middleware import RequestContextMiddleware
from app.services.container import Services, build_services
from app.services.history_store import AnalysisHistoryStore
from app.services.model_service import ModelUnavailableError, Predictor

API_DESCRIPTION = """
FakeGuard exposes a local DistilBERT sequence-classification model for headline and
article analysis. Predictions are machine-learning signals, not independent fact
verification. If the local model files are missing or invalid, the API reports the
model as unavailable and does not fabricate predictions.
""".strip()


def create_app(
    settings: Settings | None = None,
    *,
    model_service: Predictor | None = None,
    history_store: AnalysisHistoryStore | None = None,
) -> FastAPI:
    """Create the FastAPI application with optional test service overrides."""

    resolved_settings = settings or get_settings()
    configure_logging(resolved_settings.log_level)
    services: Services = build_services(
        resolved_settings,
        model_service=model_service,
        history_store=history_store,
    )

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        try:
            app.state.services.model_service.load()
        except ModelUnavailableError:
            pass
        except Exception:
            import logging

            logging.getLogger("app.main").exception("unexpected model load failure")
        yield

    docs_enabled = resolved_settings.app_env != "production"
    app = FastAPI(
        title=f"{resolved_settings.app_name} API",
        version=__version__,
        description=API_DESCRIPTION,
        docs_url="/docs" if docs_enabled else None,
        redoc_url="/redoc" if docs_enabled else None,
        openapi_tags=[
            {"name": "system", "description": "Service health"},
            {"name": "model", "description": "Local DistilBERT model status"},
            {"name": "analyses", "description": "Article classification and history"},
        ],
        lifespan=lifespan,
    )
    app.state.settings = resolved_settings
    app.state.services = services

    app.add_middleware(
        RequestContextMiddleware,
        max_request_bytes=resolved_settings.max_request_bytes,
    )
    origins = resolved_settings.cors_origins_list
    if origins:
        app.add_middleware(
            CORSMiddleware,
            allow_origins=origins,
            allow_credentials=False,
            allow_methods=["GET", "POST", "OPTIONS"],
            allow_headers=["Content-Type", "X-Request-ID"],
            expose_headers=["X-Request-ID"],
        )

    register_exception_handlers(app)
    app.include_router(health_router, prefix="/api/v1")
    app.include_router(model_router, prefix="/api/v1")
    app.include_router(analyses_router, prefix="/api/v1")

    @app.get("/", include_in_schema=False)
    def root() -> dict[str, str]:
        return {
            "service": resolved_settings.app_name,
            "version": __version__,
            "health": "/api/v1/health",
            "model": "/api/v1/model",
            "docs": "/docs" if docs_enabled else "",
        }

    return app


app = create_app()
