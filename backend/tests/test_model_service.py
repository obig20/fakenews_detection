"""Model post-processing and missing-model behavior tests."""

import math
from pathlib import Path

import pytest
from app.main import create_app
from app.services.model_service import (
    DistilBertModelService,
    ModelUnavailableError,
    compose_input_text,
    probabilities_from_logits,
)
from fastapi.testclient import TestClient
from support import make_settings


def test_probabilities_map_index_zero_to_fake_and_index_one_to_real() -> None:
    predicted, fake, real, confidence = probabilities_from_logits([10.0, 0.0])

    assert predicted == "fake"
    assert fake > 0.999
    assert real < 0.001
    assert confidence == fake
    assert math.isclose(fake + real, 1.0, rel_tol=1e-12)
    assert math.isclose(1.0 / (1.0 + math.exp(-10.0)), fake, rel_tol=1e-12)


def test_probabilities_map_real_when_index_one_has_higher_logit() -> None:
    predicted, fake, real, confidence = probabilities_from_logits([0.0, 10.0])

    assert predicted == "real"
    assert fake < 0.001
    assert real > 0.999
    assert confidence == real
    assert math.isclose(fake + real, 1.0, rel_tol=1e-12)


def test_probabilities_handle_ties_and_large_logits_without_overflow() -> None:
    pred_tie, fake_tie, real_tie, conf_tie = probabilities_from_logits([0.0, 0.0])
    assert (pred_tie, fake_tie, real_tie, conf_tie) == ("fake", 0.5, 0.5, 0.5)

    predicted, fake, real, confidence = probabilities_from_logits([1000.0, -1000.0])
    assert predicted == "fake"
    assert math.isfinite(fake) and math.isfinite(real) and math.isfinite(confidence)
    assert math.isclose(fake, 1.0, rel_tol=1e-12)


@pytest.mark.parametrize("logits", [[1.0], [1.0, 2.0, 3.0], [math.nan, 0.0], [math.inf, 0.0]])
def test_probabilities_reject_invalid_logits(logits: list[float]) -> None:
    with pytest.raises(ValueError):
        probabilities_from_logits(logits)


def test_compose_input_text_trims_and_separates_headline_and_article() -> None:
    assert compose_input_text("  Headline  ", "  Article body  ") == "Headline\n\nArticle body"


def test_missing_model_directory_reports_unavailable_without_fabricating(tmp_path: Path) -> None:
    settings = make_settings(tmp_path)
    service = DistilBertModelService(tmp_path / "does-not-exist", device_preference="cpu")
    app = create_app(settings, model_service=service)

    with TestClient(app) as client:
        health = client.get("/api/v1/health")
        model = client.get("/api/v1/model")
        analyze = client.post(
            "/api/v1/analyze",
            json={"headline": "A headline", "article": "An article body"},
        )

    assert health.status_code == 200
    assert health.json()["status"] == "degraded"
    assert health.json()["model_available"] is False

    assert model.status_code == 200
    body = model.json()
    assert body["status"] == "unavailable"
    assert body["available"] is False
    assert body["loaded"] is False
    assert body["error"] == "The configured model directory does not exist."
    assert body["architecture"] is None
    assert body["technical"] is None

    assert analyze.status_code == 503
    assert analyze.json()["error"]["code"] == "model_unavailable"
    assert not Path(settings.history_path).exists()


def test_partial_model_directory_lists_missing_required_files(tmp_path: Path) -> None:
    model_dir = tmp_path / "partial"
    model_dir.mkdir()
    (model_dir / "config.json").write_text("{}", encoding="utf-8")

    service = DistilBertModelService(model_dir, device_preference="cpu")

    with pytest.raises(ModelUnavailableError) as exc_info:
        service.load()

    message = str(exc_info.value)
    assert "Missing required model file(s)" in message
    assert "model.safetensors" in message
    assert "tokenizer.json" in message
    assert "tokenizer_config.json" in message
    assert service.get_status().available is False
