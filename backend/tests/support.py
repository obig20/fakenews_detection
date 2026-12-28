"""Shared test helpers for backend API and service tests."""

from __future__ import annotations

from dataclasses import replace
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

from app.core.config import Settings
from app.models.schemas import AnalysisResponse, ModelSummary
from app.services.model_service import (
    ModelStatus,
    ModelUnavailableError,
    PredictionResult,
)


def make_settings(tmp_path: Path, **overrides: Any) -> Settings:
    values: dict[str, Any] = {
        "_env_file": None,
        "app_env": "test",
        "log_level": "WARNING",
        "model_dir": tmp_path / "model",
        "history_path": tmp_path / "data" / "analyses.json",
        "cors_origins": "http://localhost:5173",
        "max_request_bytes": 200_000,
        "max_headline_chars": 500,
        "max_article_chars": 50_000,
        "low_confidence_threshold": 0.65,
    }
    values.update(overrides)
    return Settings(**values)


def make_status(**overrides: Any) -> ModelStatus:
    defaults: dict[str, Any] = {
        "available": True,
        "loaded": True,
        "name": "FakeGuard DistilBERT Classifier",
        "architecture": "DistilBertForSequenceClassification",
        "labels": {"0": "fake", "1": "real"},
        "max_sequence_length": 512,
        "device": "cpu",
        "parameter_count": 65_783_042,
        "detail": "Model loaded and ready for inference.",
        "error": None,
        "source": "saved_fake_news_model",
        "technical": {
            "num_hidden_layers": 6,
            "hidden_size": 768,
            "num_attention_heads": 12,
            "vocab_size": 28_996,
            "dtype": "float32",
            "load_time_seconds": 1.25,
            "dependencies": {
                "torch": "2.16.0+cpu",
                "transformers": "5.24.1",
                "tokenizers": "0.23.3",
                "safetensors": "0.8.0",
            },
        },
    }
    defaults.update(overrides)
    return ModelStatus(**defaults)


def make_prediction(
    label: str = "fake",
    *,
    fake_probability: float | None = None,
    real_probability: float | None = None,
    confidence: float | None = None,
    tokens_used: int = 42,
    was_truncated: bool = False,
) -> PredictionResult:
    if fake_probability is None:
        fake_probability = 0.92 if label == "fake" else 0.08
    if real_probability is None:
        real_probability = 1.0 - fake_probability
    if confidence is None:
        confidence = fake_probability if label == "fake" else real_probability
    return PredictionResult(
        predicted_label=label,
        fake_probability=fake_probability,
        real_probability=real_probability,
        confidence=confidence,
        tokens_used=tokens_used,
        was_truncated=was_truncated,
    )


class FakePredictor:
    """Deterministic in-memory predictor for API tests that must not load the real model."""

    def __init__(
        self,
        *,
        predictions: list[PredictionResult] | None = None,
        status: ModelStatus | None = None,
        error: Exception | None = None,
    ) -> None:
        self.predictions = list(predictions or [])
        self.status = status or make_status()
        self.error = error
        self.load_calls = 0
        self.predict_calls = 0
        self.loaded = False
        self.requests: list[tuple[str, str]] = []

    def load(self) -> None:
        self.load_calls += 1
        if not self.status.available:
            raise ModelUnavailableError(self.status.error or "The classifier is not available.")
        self.loaded = True

    def get_status(self) -> ModelStatus:
        if not self.status.available:
            return self.status
        return replace(
            self.status,
            available=self.loaded,
            loaded=self.loaded,
            detail=(
                "Model loaded and ready for inference."
                if self.loaded
                else "Model has not been loaded yet."
            ),
        )

    def predict(self, *, headline: str, article: str) -> PredictionResult:
        self.predict_calls += 1
        self.requests.append((headline, article))
        if self.error is not None:
            raise self.error
        if self.predictions:
            return self.predictions.pop(0)
        return make_prediction()


def make_analysis(
    index: int,
    *,
    label: str = "fake",
    headline: str | None = None,
    article: str = "Article body for history tests.",
    created_at: datetime | None = None,
    fake_probability: float | None = None,
    confidence: float | None = None,
) -> AnalysisResponse:
    resolved_headline = headline or f"Sample headline {index}"
    resolved_label = label
    default_fake = 0.9 if resolved_label == "fake" else 0.1
    fake = fake_probability if fake_probability is not None else default_fake
    real = 1.0 - fake
    resolved_confidence = confidence if confidence is not None else max(fake, real)
    return AnalysisResponse(
        analysis_id=f"ana_test_{index:04d}",
        created_at=created_at or (datetime(2026, 1, 1, tzinfo=UTC) + timedelta(minutes=index)),
        status="completed",
        headline=resolved_headline,
        article=article,
        predicted_label=resolved_label,
        fake_probability=fake,
        real_probability=real,
        confidence=resolved_confidence,
        model=ModelSummary(
            name="FakeGuard DistilBERT Classifier",
            architecture="DistilBertForSequenceClassification",
            device="cpu",
            max_sequence_length=512,
            labels={"0": "fake", "1": "real"},
            source="saved_fake_news_model",
        ),
        tokens_used=25 + index,
        was_truncated=False,
        warnings=[],
        limitations=["Machine-learning classification, not independent fact-checking."],
    )
