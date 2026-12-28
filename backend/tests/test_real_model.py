"""Integration tests that load and run the real local DistilBERT artifact."""

import math
from pathlib import Path

import pytest
from app.core.config import DEFAULT_MODEL_DIR
from app.main import create_app
from app.services.model_service import DistilBertModelService
from fastapi.testclient import TestClient
from support import make_settings

FAKE_HEADLINE = "SHOCKING: Secret miracle cure proves doctors are hiding the truth from you!"
FAKE_ARTICLE = (
    "Doctors are secretly hiding this miracle cure from the public. "
    "Share this shocking truth before it is deleted!"
)
REAL_HEADLINE = "Federal Reserve announces interest rate decision after policy meeting"
REAL_ARTICLE = (
    "The Federal Reserve announced its latest interest rate decision on Wednesday "
    "following a two-day policy meeting, citing stable economic data."
)


@pytest.fixture(scope="module")
def real_service() -> DistilBertModelService:
    service = DistilBertModelService(DEFAULT_MODEL_DIR, device_preference="cpu")
    service.load()
    return service


def test_real_model_loads_with_expected_metadata(real_service: DistilBertModelService) -> None:
    status = real_service.get_status()

    assert status.available is True
    assert status.loaded is True
    assert status.architecture == "DistilBertForSequenceClassification"
    assert status.labels == {"0": "fake", "1": "real"}
    assert status.max_sequence_length == 512
    assert status.device == "cpu"
    assert status.parameter_count == 65_783_042
    assert status.error is None
    assert status.technical is not None
    assert status.technical["num_hidden_layers"] == 6
    assert status.technical["hidden_size"] == 768
    assert status.technical["num_attention_heads"] == 12
    assert status.technical["vocab_size"] == 28_996
    dependencies = status.technical["dependencies"]
    assert dependencies["torch"].startswith("2.16.0")
    assert dependencies["transformers"] == "5.24.1"
    assert dependencies["safetensors"] == "0.8.0"


def test_real_model_load_is_idempotent(real_service: DistilBertModelService) -> None:
    before = real_service.get_status()
    real_service.load()
    after = real_service.get_status()

    assert before.technical is not None
    assert after.technical is not None
    assert before.technical["load_time_seconds"] == after.technical["load_time_seconds"]
    assert after.available is True


def test_real_model_maps_fake_and_real_predictions(real_service: DistilBertModelService) -> None:
    fake = real_service.predict(headline=FAKE_HEADLINE, article=FAKE_ARTICLE)
    real = real_service.predict(headline=REAL_HEADLINE, article=REAL_ARTICLE)

    assert fake.predicted_label == "fake"
    assert fake.fake_probability > 0.95
    assert fake.real_probability < 0.05
    assert fake.confidence == pytest.approx(fake.fake_probability)
    assert math.isclose(fake.fake_probability + fake.real_probability, 1.0, rel_tol=1e-6)
    assert 0 < fake.tokens_used <= 512
    assert fake.was_truncated is False

    assert real.predicted_label == "real"
    assert real.real_probability > 0.95
    assert real.fake_probability < 0.05
    assert real.confidence == pytest.approx(real.real_probability)
    assert math.isclose(real.fake_probability + real.real_probability, 1.0, rel_tol=1e-6)
    assert 0 < real.tokens_used <= 512
    assert real.was_truncated is False


def test_real_model_truncates_long_text_at_512_tokens(real_service: DistilBertModelService) -> None:
    result = real_service.predict(
        headline="Long report",
        article=" ".join(["breaking news report"] * 2000),
    )

    assert result.tokens_used == 512
    assert result.was_truncated is True
    assert result.predicted_label in {"fake", "real"}
    assert math.isclose(result.fake_probability + result.real_probability, 1.0, rel_tol=1e-6)


def test_real_model_api_end_to_end(tmp_path: Path, real_service: DistilBertModelService) -> None:
    settings = make_settings(tmp_path)
    with TestClient(create_app(settings, model_service=real_service)) as client:
        response = client.post(
            "/api/v1/analyze",
            json={"headline": FAKE_HEADLINE, "article": FAKE_ARTICLE},
        )
        assert response.status_code == 200
        body = response.json()
        assert body["predicted_label"] == "fake"
        assert body["fake_probability"] > 0.95
        assert body["real_probability"] < 0.05
        assert body["confidence"] == pytest.approx(body["fake_probability"])
        assert body["model"]["architecture"] == "DistilBertForSequenceClassification"
        assert body["model"]["labels"] == {"0": "fake", "1": "real"}
        assert body["tokens_used"] > 0
        assert body["was_truncated"] is False
        assert body["warnings"] == []

        detail = client.get(f"/api/v1/analyses/{body['analysis_id']}")
        assert detail.status_code == 200
        assert detail.json()["analysis_id"] == body["analysis_id"]

        history = client.get("/api/v1/analyses")
        assert history.status_code == 200
        assert history.json()["label_counts"] == {"fake": 1, "real": 0}

        model = client.get("/api/v1/model")
        health = client.get("/api/v1/health")
        assert model.json()["available"] is True
        assert health.json()["status"] == "ok"

    assert Path(settings.history_path).is_file()
