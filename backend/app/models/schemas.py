"""Pydantic request and response schemas."""

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

PredictionLabel = Literal["fake", "real"]


class APIModel(BaseModel):
    """Base model that permits descriptive model-related field names."""

    model_config = ConfigDict(protected_namespaces=())


class ErrorDetail(APIModel):
    code: str
    message: str
    details: Any | None = None


class ErrorResponse(APIModel):
    error: ErrorDetail


class HealthResponse(APIModel):
    status: Literal["ok", "degraded"]
    service: str
    version: str
    model_available: bool
    timestamp: datetime


class ModelTechnicalInfo(APIModel):
    num_hidden_layers: int | None = None
    hidden_size: int | None = None
    num_attention_heads: int | None = None
    vocab_size: int | None = None
    dtype: str | None = None
    load_time_seconds: float | None = None
    dependencies: dict[str, str] = Field(default_factory=dict)


class ModelStatusResponse(APIModel):
    status: Literal["available", "unavailable"]
    available: bool
    loaded: bool
    name: str
    architecture: str | None = None
    labels: dict[str, str] = Field(default_factory=dict)
    max_sequence_length: int | None = None
    device: str | None = None
    parameter_count: int | None = None
    detail: str
    error: str | None = None
    source: str
    technical: ModelTechnicalInfo | None = None


class ModelSummary(APIModel):
    name: str
    architecture: str
    device: str
    max_sequence_length: int
    labels: dict[str, str]
    source: str


class AnalyzeRequest(APIModel):
    model_config = ConfigDict(extra="forbid", protected_namespaces=())

    headline: str = Field(min_length=1)
    article: str = Field(min_length=1)

    @field_validator("headline", "article")
    @classmethod
    def strip_and_reject_blank(cls, value: str, info) -> str:
        stripped = value.strip()
        if not stripped:
            field_name = str(info.field_name or "value").capitalize()
            raise ValueError(f"{field_name} must not be blank.")
        return stripped


class AnalysisResponse(APIModel):
    analysis_id: str
    created_at: datetime
    status: Literal["completed"]
    headline: str
    article: str
    predicted_label: PredictionLabel
    fake_probability: float = Field(ge=0.0, le=1.0)
    real_probability: float = Field(ge=0.0, le=1.0)
    confidence: float = Field(ge=0.0, le=1.0)
    model: ModelSummary
    tokens_used: int = Field(ge=1)
    was_truncated: bool
    warnings: list[str] = Field(default_factory=list)
    limitations: list[str] = Field(default_factory=list)


class AnalysisSummary(APIModel):
    analysis_id: str
    created_at: datetime
    status: Literal["completed"]
    headline: str
    predicted_label: PredictionLabel
    confidence: float = Field(ge=0.0, le=1.0)
    fake_probability: float = Field(ge=0.0, le=1.0)
    real_probability: float = Field(ge=0.0, le=1.0)
    model_name: str
    was_truncated: bool

    @classmethod
    def from_analysis(cls, analysis: AnalysisResponse) -> "AnalysisSummary":
        return cls(
            analysis_id=analysis.analysis_id,
            created_at=analysis.created_at,
            status=analysis.status,
            headline=analysis.headline,
            predicted_label=analysis.predicted_label,
            confidence=analysis.confidence,
            fake_probability=analysis.fake_probability,
            real_probability=analysis.real_probability,
            model_name=analysis.model.name,
            was_truncated=analysis.was_truncated,
        )


class AnalysisListResponse(APIModel):
    items: list[AnalysisSummary]
    total: int = Field(ge=0)
    limit: int = Field(ge=1)
    offset: int = Field(ge=0)
    label_counts: dict[str, int]
