"""Singleton DistilBERT loading and inference service."""

from __future__ import annotations

import logging
import math
import threading
import time
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import UTC, datetime
from importlib.metadata import PackageNotFoundError, version
from pathlib import Path
from typing import Any, Protocol

logger = logging.getLogger("app.model")

REQUIRED_MODEL_FILES = (
    "config.json",
    "model.safetensors",
    "tokenizer.json",
    "tokenizer_config.json",
)
EXPECTED_LABELS = {"0": "fake", "1": "real"}


class ModelUnavailableError(RuntimeError):
    """Raised when the model cannot be validated, loaded, or found."""


class ModelInferenceError(RuntimeError):
    """Raised when a loaded model fails while scoring text."""


@dataclass(frozen=True, slots=True)
class ModelStatus:
    available: bool
    loaded: bool
    name: str
    architecture: str | None
    labels: dict[str, str]
    max_sequence_length: int | None
    device: str | None
    parameter_count: int | None
    detail: str
    error: str | None
    source: str
    technical: dict[str, Any] | None = None


@dataclass(frozen=True, slots=True)
class PredictionResult:
    predicted_label: str
    fake_probability: float
    real_probability: float
    confidence: float
    tokens_used: int
    was_truncated: bool


class Predictor(Protocol):
    """Interface required by the analysis service."""

    def load(self) -> None: ...

    def get_status(self) -> ModelStatus: ...

    def predict(self, *, headline: str, article: str) -> PredictionResult: ...


def compose_input_text(headline: str, article: str) -> str:
    """Combine a headline and body into one sequence for the single-input model."""

    return f"{headline.strip()}\n\n{article.strip()}"


def probabilities_from_logits(logits: Sequence[float]) -> tuple[str, float, float, float]:
    """Apply softmax and map index 0 to fake and index 1 to real."""

    if len(logits) != 2:
        raise ValueError("Expected exactly two classification logits.")
    values = [float(value) for value in logits]
    if not all(math.isfinite(value) for value in values):
        raise ValueError("Model returned non-finite logits.")
    peak = max(values)
    exponentials = [math.exp(value - peak) for value in values]
    total = sum(exponentials)
    if total <= 0 or not math.isfinite(total):
        raise ValueError("Model returned invalid probability scores.")
    fake_probability = exponentials[0] / total
    real_probability = exponentials[1] / total
    predicted_label = "fake" if fake_probability >= real_probability else "real"
    confidence = fake_probability if predicted_label == "fake" else real_probability
    return predicted_label, fake_probability, real_probability, confidence


def _dependency_version(package: str) -> str:
    try:
        return version(package)
    except PackageNotFoundError:
        return "not installed"


class DistilBertModelService:
    """Load the local DistilBERT classifier once and serve thread-safe predictions."""

    def __init__(
        self,
        model_dir: str | Path,
        *,
        display_name: str = "FakeGuard DistilBERT Classifier",
        device_preference: str = "auto",
    ) -> None:
        self._model_dir = Path(model_dir).expanduser()
        self._display_name = display_name
        self._device_preference = device_preference
        self._load_lock = threading.RLock()
        self._inference_lock = threading.Lock()
        self._loaded = False
        self._load_error: str | None = None
        self._tokenizer: Any = None
        self._model: Any = None
        self._torch: Any = None
        self._device: str | None = None
        self._max_length: int | None = None
        self._labels: dict[str, str] = {}
        self._parameter_count: int | None = None
        self._load_seconds: float | None = None
        self._loaded_at: datetime | None = None
        self._technical: dict[str, Any] | None = None

    @property
    def model_dir(self) -> Path:
        return self._model_dir

    def _source_label(self) -> str:
        parts = self._model_dir.parts
        if len(parts) >= 2 and parts[-1] != parts[-2]:
            return f"{parts[-2]}/{parts[-1]}"
        return parts[-1] if parts else self._model_dir.name

    def _missing_files(self) -> list[str]:
        if not self._model_dir.is_dir():
            return list(REQUIRED_MODEL_FILES)
        return [name for name in REQUIRED_MODEL_FILES if not (self._model_dir / name).is_file()]

    def _reset_failed_state(self, message: str) -> None:
        self._loaded = False
        self._load_error = message
        self._tokenizer = None
        self._model = None
        self._torch = None
        self._device = None
        self._max_length = None
        self._labels = {}
        self._parameter_count = None
        self._load_seconds = None
        self._loaded_at = None
        self._technical = None

    def load(self, *, force: bool = False) -> None:
        """Validate and load the local model into memory exactly once."""

        with self._load_lock:
            if self._loaded and not force:
                return
            if self._load_error and not force:
                raise ModelUnavailableError(self._load_error)

            self._load_error = None
            if not self._model_dir.is_dir():
                message = "The configured model directory does not exist."
                self._reset_failed_state(message)
                logger.warning(
                    "model unavailable",
                    extra={
                        "error_code": "model_unavailable",
                        "model_source": self._source_label(),
                        "model_name": self._display_name,
                    },
                )
                raise ModelUnavailableError(message)

            missing_files = self._missing_files()
            if missing_files:
                message = "Missing required model file(s): " + ", ".join(missing_files) + "."
                self._reset_failed_state(message)
                logger.warning(
                    "model unavailable",
                    extra={
                        "error_code": "model_unavailable",
                        "model_source": self._source_label(),
                        "model_name": self._display_name,
                    },
                )
                raise ModelUnavailableError(message)

            try:
                import torch
                from transformers import AutoModelForSequenceClassification, AutoTokenizer
            except Exception as exc:
                message = "Required inference libraries (torch and transformers) are unavailable."
                self._reset_failed_state(message)
                logger.exception("inference libraries unavailable")
                raise ModelUnavailableError(message) from exc

            started = time.perf_counter()
            try:
                tokenizer = AutoTokenizer.from_pretrained(
                    str(self._model_dir),
                    local_files_only=True,
                    trust_remote_code=False,
                )
                model = AutoModelForSequenceClassification.from_pretrained(
                    str(self._model_dir),
                    local_files_only=True,
                    trust_remote_code=False,
                )

                config = model.config
                if getattr(config, "model_type", None) != "distilbert":
                    raise ModelUnavailableError(
                        "The artifact is not a DistilBERT model as required by this application."
                    )
                architectures = list(getattr(config, "architectures", []) or [])
                if (
                    "DistilBertForSequenceClassification" not in architectures
                    and type(model).__name__ != "DistilBertForSequenceClassification"
                ):
                    raise ModelUnavailableError(
                        "The artifact is not a DistilBERT sequence-classification model."
                    )

                labels = {str(key): str(value) for key, value in (config.id2label or {}).items()}
                if (
                    int(getattr(config, "num_labels", 0)) != 2
                    or labels != EXPECTED_LABELS
                    or {str(k): str(v) for k, v in (config.label2id or {}).items()}
                    != {"fake": "0", "real": "1"}
                ):
                    raise ModelUnavailableError(
                        "The model label configuration does not match expected labels "
                        "0=fake and 1=real."
                    )

                for method_name in ("tokenize", "num_special_tokens_to_add", "__call__"):
                    if not callable(getattr(tokenizer, method_name, None)):
                        raise ModelUnavailableError(
                            "The tokenizer does not expose the required tokenization interface."
                        )

                max_length = int(getattr(config, "max_position_embeddings", 512))
                tokenizer_limit = getattr(tokenizer, "model_max_length", None)
                if isinstance(tokenizer_limit, int) and 0 < tokenizer_limit < max_length:
                    max_length = tokenizer_limit
                if not 0 < max_length <= 4096:
                    raise ModelUnavailableError(
                        "The model reports an invalid maximum sequence length."
                    )

                use_cuda = torch.cuda.is_available() and self._device_preference in {"auto", "cuda"}
                device = "cuda" if use_cuda else "cpu"
                model.to(device)
                model.eval()

                parameter_count = int(sum(parameter.numel() for parameter in model.parameters()))
                dtype = str(getattr(model, "dtype", "float32")).replace("torch.", "")
                load_seconds = round(time.perf_counter() - started, 2)
                technical = {
                    "num_hidden_layers": int(getattr(config, "n_layers", 0)) or None,
                    "hidden_size": int(getattr(config, "dim", 0)) or None,
                    "num_attention_heads": int(getattr(config, "n_heads", 0)) or None,
                    "vocab_size": int(getattr(config, "vocab_size", 0)) or None,
                    "dtype": dtype,
                    "load_time_seconds": load_seconds,
                    "dependencies": {
                        "torch": _dependency_version("torch"),
                        "transformers": _dependency_version("transformers"),
                        "tokenizers": _dependency_version("tokenizers"),
                        "safetensors": _dependency_version("safetensors"),
                    },
                }

                self._tokenizer = tokenizer
                self._model = model
                self._torch = torch
                self._device = device
                self._max_length = max_length
                self._labels = labels
                self._parameter_count = parameter_count
                self._load_seconds = load_seconds
                self._loaded_at = datetime.now(UTC)
                self._technical = technical
                self._loaded = True
                self._load_error = None

                logger.info(
                    "model loaded",
                    extra={
                        "model_name": self._display_name,
                        "model_source": self._source_label(),
                        "device": device,
                        "parameter_count": parameter_count,
                        "load_time_seconds": load_seconds,
                    },
                )
            except ModelUnavailableError as exc:
                self._reset_failed_state(str(exc))
                logger.warning(
                    "model unavailable",
                    extra={
                        "error_code": "model_unavailable",
                        "model_source": self._source_label(),
                        "model_name": self._display_name,
                    },
                )
                raise
            except Exception as exc:
                message = (
                    "The local model could not be loaded. Check the model files and "
                    "runtime versions."
                )
                self._reset_failed_state(message)
                logger.exception(
                    "model loading failed",
                    extra={
                        "error_code": "model_load_failed",
                        "model_source": self._source_label(),
                        "model_name": self._display_name,
                    },
                )
                raise ModelUnavailableError(message) from exc

    def get_status(self) -> ModelStatus:
        """Return the current model state without triggering a new load attempt."""

        with self._load_lock:
            return ModelStatus(
                available=self._loaded,
                loaded=self._loaded,
                name=self._display_name,
                architecture=(
                    type(self._model).__name__ if self._loaded and self._model is not None else None
                ),
                labels=dict(self._labels) if self._loaded else {},
                max_sequence_length=self._max_length if self._loaded else None,
                device=self._device if self._loaded else None,
                parameter_count=self._parameter_count if self._loaded else None,
                detail=(
                    "Model loaded and ready for inference."
                    if self._loaded
                    else (self._load_error or "Model has not been loaded yet.")
                ),
                error=None if self._loaded else self._load_error,
                source=self._source_label(),
                technical=dict(self._technical) if self._loaded and self._technical else None,
            )

    def predict(self, *, headline: str, article: str) -> PredictionResult:
        """Run one CPU/GPU inference pass using the already-loaded tokenizer and model."""

        self.load()
        with self._inference_lock:
            with self._load_lock:
                if not self._loaded or self._model is None or self._tokenizer is None:
                    raise ModelUnavailableError("The classifier is not available.")
                tokenizer = self._tokenizer
                model = self._model
                torch = self._torch
                device = self._device or "cpu"
                max_length = self._max_length or 512

            text = compose_input_text(headline, article)
            try:
                full_token_count = len(tokenizer.tokenize(text)) + int(
                    tokenizer.num_special_tokens_to_add(pair=False)
                )
                was_truncated = full_token_count > max_length
                encoded = tokenizer(
                    text,
                    add_special_tokens=True,
                    truncation=True,
                    max_length=max_length,
                    return_tensors="pt",
                    return_token_type_ids=False,
                )
                tokens_used = int(encoded["attention_mask"].sum().item())
                model_inputs = {
                    key: value.to(device) if hasattr(value, "to") else value
                    for key, value in encoded.items()
                }
                with torch.inference_mode():
                    outputs = model(**model_inputs)
                    logits_tensor = outputs.logits
                if tuple(logits_tensor.shape) != (1, 2):
                    raise ValueError(
                        f"Unexpected model output shape: {tuple(logits_tensor.shape)}"
                    )
                logits = [float(value) for value in logits_tensor[0].detach().cpu().tolist()]
                predicted_label, fake_probability, real_probability, confidence = (
                    probabilities_from_logits(logits)
                )
                return PredictionResult(
                    predicted_label=predicted_label,
                    fake_probability=fake_probability,
                    real_probability=real_probability,
                    confidence=confidence,
                    tokens_used=tokens_used,
                    was_truncated=was_truncated,
                )
            except ModelUnavailableError:
                raise
            except Exception as exc:
                logger.exception(
                    "model inference failed",
                    extra={"error_code": "inference_failed", "model_name": self._display_name},
                )
                raise ModelInferenceError(
                    "The model failed to analyze the provided headline and article."
                ) from exc
