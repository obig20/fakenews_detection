"""Analysis orchestration and persistence."""

from __future__ import annotations

import logging
from datetime import UTC, datetime
from uuid import uuid4

from app.core.config import Settings
from app.core.errors import AppError
from app.models.schemas import AnalysisResponse, ModelSummary
from app.services.history_store import AnalysisHistoryStore, HistoryStoreError
from app.services.model_service import (
    ModelInferenceError,
    ModelUnavailableError,
    Predictor,
)

logger = logging.getLogger("app.analysis")

BASE_LIMITATIONS = [
    "This is a machine-learning classification based on learned text patterns, not "
    "independent fact-checking or proof that an article is true or false.",
    "The model evaluates only the submitted headline and article text; it does not "
    "search external sources, verify claims, or assess source credibility.",
    "Training data, model provenance, calibration, and evaluation metrics were not "
    "included with the local model directory, so out-of-domain performance is unknown.",
    "The classifier processes at most 512 WordPiece tokens; longer submissions are "
    "truncated and the end of the text is not analyzed.",
]


class AnalysisService:
    """Validate input, run DistilBERT inference, and persist completed analyses."""

    def __init__(
        self,
        settings: Settings,
        model_service: Predictor,
        history_store: AnalysisHistoryStore,
    ) -> None:
        self._settings = settings
        self._model_service = model_service
        self._history_store = history_store

    def _validate_lengths(self, *, headline: str, article: str) -> None:
        if len(headline) > self._settings.max_headline_chars:
            raise AppError(
                "Headline exceeds the maximum length of "
                f"{self._settings.max_headline_chars} characters.",
                status_code=422,
                code="input_too_long",
                details={
                    "field": "headline",
                    "max_length": self._settings.max_headline_chars,
                },
            )
        if len(article) > self._settings.max_article_chars:
            raise AppError(
                "Article exceeds the maximum length of "
                f"{self._settings.max_article_chars} characters.",
                status_code=422,
                code="input_too_long",
                details={
                    "field": "article",
                    "max_length": self._settings.max_article_chars,
                },
            )

    def analyze(self, *, headline: str, article: str) -> AnalysisResponse:
        """Classify one article and add the result to local history."""

        self._validate_lengths(headline=headline, article=article)

        try:
            prediction = self._model_service.predict(headline=headline, article=article)
        except ModelUnavailableError as exc:
            raise AppError(
                str(exc),
                status_code=503,
                code="model_unavailable",
            ) from exc
        except ModelInferenceError as exc:
            logger.error(
                "inference failed",
                extra={"error_code": "inference_failed"},
            )
            raise AppError(
                str(exc),
                status_code=500,
                code="inference_failed",
            ) from exc
        except Exception as exc:
            logger.exception(
                "unexpected inference error",
                extra={"error_code": "inference_failed"},
            )
            raise AppError(
                "The model failed while analyzing this article.",
                status_code=500,
                code="inference_failed",
            ) from exc

        model_status = self._model_service.get_status()
        if not model_status.available:
            raise AppError(
                model_status.error or "The classifier is not available.",
                status_code=503,
                code="model_unavailable",
            )

        analysis_id = f"ana_{uuid4().hex[:16]}"
        created_at = datetime.now(UTC)
        warnings: list[str] = []
        if prediction.was_truncated:
            warnings.append(
                "The combined headline and article exceeded the model's 512-token limit "
                "and was truncated before inference."
            )
        if prediction.confidence < self._settings.low_confidence_threshold:
            warnings.append(
                "The model's confidence is close to the decision boundary. Treat this "
                "classification as uncertain."
            )

        analysis = AnalysisResponse(
            analysis_id=analysis_id,
            created_at=created_at,
            status="completed",
            headline=headline,
            article=article,
            predicted_label=prediction.predicted_label,
            fake_probability=prediction.fake_probability,
            real_probability=prediction.real_probability,
            confidence=prediction.confidence,
            model=ModelSummary(
                name=model_status.name,
                architecture=model_status.architecture or "DistilBertForSequenceClassification",
                device=model_status.device or "cpu",
                max_sequence_length=model_status.max_sequence_length or 512,
                labels=model_status.labels or {"0": "fake", "1": "real"},
                source=model_status.source,
            ),
            tokens_used=max(1, prediction.tokens_used),
            was_truncated=prediction.was_truncated,
            warnings=warnings,
            limitations=list(BASE_LIMITATIONS),
        )

        try:
            self._history_store.add(analysis)
        except HistoryStoreError as exc:
            logger.exception(
                "history persistence failed",
                extra={"error_code": "history_write_failed", "analysis_id": analysis_id},
            )
            raise AppError(
                "The analysis completed but could not be saved to local history.",
                status_code=500,
                code="history_write_failed",
            ) from exc

        logger.info(
            "analysis completed",
            extra={
                "analysis_id": analysis_id,
                "predicted_label": prediction.predicted_label,
                "confidence": round(prediction.confidence, 4),
                "was_truncated": prediction.was_truncated,
                "model_name": model_status.name,
            },
        )
        return analysis
