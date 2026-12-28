"""API endpoint, validation, history, and error-envelope tests."""

import json
from pathlib import Path

import pytest
from app.main import create_app
from app.services.history_store import AnalysisHistoryStore, HistoryStoreError
from app.services.model_service import ModelInferenceError, ModelUnavailableError
from fastapi.testclient import TestClient
from support import FakePredictor, make_analysis, make_prediction, make_settings, make_status


def test_health_model_status_docs_and_root(tmp_path: Path) -> None:
    fake = FakePredictor()
    app = create_app(make_settings(tmp_path), model_service=fake)

    with TestClient(app) as client:
        health = client.get("/api/v1/health")
        model = client.get("/api/v1/model")
        docs = client.get("/docs")
        openapi = client.get("/openapi.json")
        root = client.get("/")

    assert fake.load_calls == 1
    assert health.status_code == 200
    assert health.json()["status"] == "ok"
    assert health.json()["model_available"] is True
    assert health.json()["service"] == "FakeGuard"
    assert health.json()["version"] == "1.0.0"

    assert model.status_code == 200
    body = model.json()
    assert body["status"] == "available"
    assert body["available"] is True
    assert body["loaded"] is True
    assert body["name"] == "FakeGuard DistilBERT Classifier"
    assert body["architecture"] == "DistilBertForSequenceClassification"
    assert body["labels"] == {"0": "fake", "1": "real"}
    assert body["max_sequence_length"] == 512
    assert body["device"] == "cpu"
    assert body["parameter_count"] == 65_783_042
    assert body["technical"]["num_hidden_layers"] == 6
    assert body["technical"]["dependencies"]["transformers"] == "5.24.1"

    assert docs.status_code == 200
    assert openapi.status_code == 200
    paths = openapi.json()["paths"]
    for path in (
        "/api/v1/health",
        "/api/v1/model",
        "/api/v1/analyze",
        "/api/v1/analyses",
        "/api/v1/analyses/{analysis_id}",
    ):
        assert path in paths

    assert root.status_code == 200
    assert root.json()["docs"] == "/docs"


def test_analyze_persists_completed_analysis_and_can_be_retrieved(tmp_path: Path) -> None:
    settings = make_settings(tmp_path)
    fake = FakePredictor(
        predictions=[
            make_prediction(
                "fake",
                fake_probability=0.91,
                real_probability=0.09,
                confidence=0.91,
                tokens_used=37,
            )
        ]
    )

    with TestClient(create_app(settings, model_service=fake)) as client:
        response = client.post(
            "/api/v1/analyze",
            json={"headline": "  A dramatic headline  ", "article": "  Full article body.  "},
            headers={"X-Request-ID": "req-test-1"},
        )
        assert response.status_code == 200
        assert response.headers["X-Request-ID"] == "req-test-1"
        body = response.json()
        analysis_id = body["analysis_id"]

        assert analysis_id.startswith("ana_")
        assert body["status"] == "completed"
        assert body["headline"] == "A dramatic headline"
        assert body["article"] == "Full article body."
        assert body["predicted_label"] == "fake"
        assert body["fake_probability"] == pytest.approx(0.91)
        assert body["real_probability"] == pytest.approx(0.09)
        assert body["confidence"] == pytest.approx(0.91)
        assert body["tokens_used"] == 37
        assert body["was_truncated"] is False
        assert body["warnings"] == []
        assert len(body["limitations"]) >= 3
        assert body["model"]["name"] == "FakeGuard DistilBERT Classifier"
        assert body["model"]["architecture"] == "DistilBertForSequenceClassification"
        assert body["model"]["labels"] == {"0": "fake", "1": "real"}

        detail = client.get(f"/api/v1/analyses/{analysis_id}")
        assert detail.status_code == 200
        assert detail.json() == body

        listing = client.get("/api/v1/analyses")
        assert listing.status_code == 200
        listed = listing.json()
        assert listed["total"] == 1
        assert listed["limit"] == 20
        assert listed["offset"] == 0
        assert listed["label_counts"] == {"fake": 1, "real": 0}
        assert listed["items"][0]["analysis_id"] == analysis_id
        assert listed["items"][0]["model_name"] == "FakeGuard DistilBERT Classifier"

    assert fake.requests == [("A dramatic headline", "Full article body.")]
    history_path = Path(settings.history_path)
    assert history_path.is_file()
    saved = json.loads(history_path.read_text(encoding="utf-8"))
    assert len(saved) == 1
    assert saved[0]["analysis_id"] == analysis_id
    assert saved[0]["predicted_label"] == "fake"

    with TestClient(create_app(settings, model_service=FakePredictor())) as reloaded_client:
        persisted = reloaded_client.get(f"/api/v1/analyses/{analysis_id}")
        assert persisted.status_code == 200
        assert persisted.json()["analysis_id"] == analysis_id


def test_analyze_real_classification_adds_low_confidence_and_truncation_warnings(
    tmp_path: Path,
) -> None:
    fake = FakePredictor(
        predictions=[
            make_prediction(
                "real",
                fake_probability=0.38,
                real_probability=0.62,
                confidence=0.62,
                tokens_used=512,
                was_truncated=True,
            )
        ]
    )

    with TestClient(create_app(make_settings(tmp_path), model_service=fake)) as client:
        response = client.post(
            "/api/v1/analyze",
            json={"headline": "Policy update", "article": "Long article body."},
        )

    assert response.status_code == 200
    body = response.json()
    assert body["predicted_label"] == "real"
    assert body["fake_probability"] == pytest.approx(0.38)
    assert body["real_probability"] == pytest.approx(0.62)
    assert body["confidence"] == pytest.approx(0.62)
    assert body["tokens_used"] == 512
    assert body["was_truncated"] is True
    assert len(body["warnings"]) == 2
    assert any("truncated" in warning.lower() for warning in body["warnings"])
    assert any("decision boundary" in warning.lower() for warning in body["warnings"])


def test_analyze_validation_errors_and_input_length_limits(tmp_path: Path) -> None:
    settings = make_settings(
        tmp_path,
        max_headline_chars=10,
        max_article_chars=20,
    )
    fake = FakePredictor()

    with TestClient(create_app(settings, model_service=fake)) as client:
        blank_headline = client.post(
            "/api/v1/analyze",
            json={"headline": "", "article": "Okay"},
        )
        blank_article = client.post(
            "/api/v1/analyze",
            json={"headline": "Okay", "article": "   "},
        )
        missing_article = client.post("/api/v1/analyze", json={"headline": "Okay"})
        extra_field = client.post(
            "/api/v1/analyze",
            json={"headline": "Okay", "article": "Okay", "unexpected": True},
        )
        long_headline = client.post(
            "/api/v1/analyze",
            json={"headline": "x" * 11, "article": "Okay"},
        )
        long_article = client.post(
            "/api/v1/analyze",
            json={"headline": "Okay", "article": "y" * 21},
        )

    for response in (blank_headline, blank_article, missing_article, extra_field):
        assert response.status_code == 422
        body = response.json()
        assert body["error"]["code"] == "validation_error"
        assert body["error"]["details"]["errors"]

    assert blank_article.json()["error"]["details"]["errors"][0]["field"] == "article"

    assert long_headline.status_code == 422
    assert long_headline.json()["error"]["code"] == "input_too_long"
    assert long_headline.json()["error"]["details"] == {"field": "headline", "max_length": 10}
    assert long_article.status_code == 422
    assert long_article.json()["error"]["code"] == "input_too_long"
    assert long_article.json()["error"]["details"] == {"field": "article", "max_length": 20}

    assert fake.predict_calls == 0
    assert not Path(settings.history_path).exists()


def test_analyze_model_unavailable_returns_503_and_no_history(tmp_path: Path) -> None:
    unavailable = make_status(
        available=False,
        loaded=False,
        architecture=None,
        labels={},
        max_sequence_length=None,
        device=None,
        parameter_count=None,
        detail="Missing required model file(s): model.safetensors.",
        error="Missing required model file(s): model.safetensors.",
        technical=None,
    )
    fake = FakePredictor(
        status=unavailable,
        error=ModelUnavailableError("Missing required model file(s): model.safetensors."),
    )
    settings = make_settings(tmp_path)

    with TestClient(create_app(settings, model_service=fake)) as client:
        health = client.get("/api/v1/health")
        model = client.get("/api/v1/model")
        response = client.post(
            "/api/v1/analyze",
            json={"headline": "A headline", "article": "An article body"},
        )

    assert health.json()["status"] == "degraded"
    assert health.json()["model_available"] is False
    assert model.json()["status"] == "unavailable"
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "model_unavailable"
    assert "Missing required model file" in response.json()["error"]["message"]
    assert not Path(settings.history_path).exists()


@pytest.mark.parametrize(
    "error",
    [
        ModelInferenceError("The model failed to analyze the provided headline and article."),
        RuntimeError("unexpected failure"),
    ],
)
def test_analyze_inference_failure_returns_500_without_history(
    tmp_path: Path,
    error: Exception,
) -> None:
    settings = make_settings(tmp_path)
    fake = FakePredictor(error=error)

    with TestClient(create_app(settings, model_service=fake)) as client:
        response = client.post(
            "/api/v1/analyze",
            json={"headline": "A headline", "article": "An article body"},
        )

    assert response.status_code == 500
    assert response.json()["error"]["code"] == "inference_failed"
    assert not Path(settings.history_path).exists()


def test_history_search_filter_pagination_and_overall_label_counts(tmp_path: Path) -> None:
    history_path = tmp_path / "history.json"
    store = AnalysisHistoryStore(history_path)
    for index in range(5):
        label = "fake" if index % 2 == 0 else "real"
        topic = "Economy report" if index in (1, 3) else "Health report"
        store.add(make_analysis(index, label=label, headline=f"{topic} {index}"))

    settings = make_settings(tmp_path, history_path=history_path)
    with TestClient(
        create_app(settings, model_service=FakePredictor(), history_store=store)
    ) as client:
        first_page = client.get("/api/v1/analyses", params={"limit": 2, "offset": 0})
        second_page = client.get("/api/v1/analyses", params={"limit": 2, "offset": 2})
        fake_only = client.get("/api/v1/analyses", params={"label": "fake", "limit": 10})
        search = client.get("/api/v1/analyses", params={"q": "ECONOMY"})
        combined = client.get("/api/v1/analyses", params={"q": "economy", "label": "real"})
        combined_fake = client.get("/api/v1/analyses", params={"q": "economy", "label": "fake"})
        beyond = client.get("/api/v1/analyses", params={"offset": 10})
        bad_limit = client.get("/api/v1/analyses", params={"limit": 0})
        bad_label = client.get("/api/v1/analyses", params={"label": "unknown"})

    assert first_page.status_code == 200
    first = first_page.json()
    assert first["total"] == 5
    assert first["label_counts"] == {"fake": 3, "real": 2}
    assert [item["analysis_id"] for item in first["items"]] == ["ana_test_0004", "ana_test_0003"]
    assert [item["analysis_id"] for item in second_page.json()["items"]] == [
        "ana_test_0002",
        "ana_test_0001",
    ]

    fake_body = fake_only.json()
    assert fake_body["total"] == 3
    assert len(fake_body["items"]) == 3
    assert all(item["predicted_label"] == "fake" for item in fake_body["items"])
    assert fake_body["label_counts"] == {"fake": 3, "real": 2}

    search_body = search.json()
    assert search_body["total"] == 2
    assert {item["analysis_id"] for item in search_body["items"]} == {
        "ana_test_0001",
        "ana_test_0003",
    }

    combined_body = combined.json()
    assert combined_body["total"] == 2
    assert [item["analysis_id"] for item in combined_body["items"]] == [
        "ana_test_0003",
        "ana_test_0001",
    ]
    assert combined_fake.json()["total"] == 0
    assert combined_fake.json()["items"] == []

    beyond_body = beyond.json()
    assert beyond_body["total"] == 5
    assert beyond_body["items"] == []

    assert bad_limit.status_code == 422
    assert bad_limit.json()["error"]["code"] == "validation_error"
    assert bad_label.status_code == 422
    assert bad_label.json()["error"]["code"] == "validation_error"


def test_get_unknown_analysis_returns_404_envelope(tmp_path: Path) -> None:
    with TestClient(create_app(make_settings(tmp_path), model_service=FakePredictor())) as client:
        response = client.get("/api/v1/analyses/ana_missing")

    assert response.status_code == 404
    assert response.json()["error"]["code"] == "analysis_not_found"


def test_history_write_failure_returns_500_after_inference(tmp_path: Path, monkeypatch) -> None:
    store = AnalysisHistoryStore(tmp_path / "history.json")
    settings = make_settings(tmp_path, history_path=tmp_path / "history.json")

    def fail_add(_analysis) -> None:
        raise HistoryStoreError("disk full")

    monkeypatch.setattr(store, "add", fail_add)
    fake = FakePredictor()

    with TestClient(
        create_app(settings, model_service=fake, history_store=store)
    ) as client:
        response = client.post(
            "/api/v1/analyze",
            json={"headline": "A headline", "article": "An article body"},
        )

    assert fake.predict_calls == 1
    assert response.status_code == 500
    assert response.json()["error"]["code"] == "history_write_failed"


def test_cors_headers_request_id_and_unknown_routes(tmp_path: Path) -> None:
    settings = make_settings(tmp_path, cors_origins="http://localhost:5173")
    with TestClient(create_app(settings, model_service=FakePredictor())) as client:
        preflight = client.options(
            "/api/v1/analyze",
            headers={
                "Origin": "http://localhost:5173",
                "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Headers": "Content-Type",
            },
        )
        provided_id = client.get("/api/v1/health", headers={"X-Request-ID": "my-request-id"})
        generated_id = client.get("/api/v1/health")
        unknown = client.get("/api/v1/not-a-route")
        wrong_method = client.put("/api/v1/health")

    assert preflight.status_code == 200
    assert preflight.headers["access-control-allow-origin"] == "http://localhost:5173"
    assert "POST" in preflight.headers["access-control-allow-methods"]
    assert provided_id.headers["X-Request-ID"] == "my-request-id"
    assert generated_id.headers["X-Request-ID"]
    assert unknown.status_code == 404
    assert unknown.json()["error"]["code"] == "not_found"
    assert wrong_method.status_code == 405
    assert wrong_method.json()["error"]["code"] == "method_not_allowed"


def test_request_size_limit_returns_413_envelope(tmp_path: Path) -> None:
    settings = make_settings(tmp_path, max_request_bytes=150)
    with TestClient(create_app(settings, model_service=FakePredictor())) as client:
        response = client.post(
            "/api/v1/analyze",
            json={"headline": "Headline", "article": "x" * 500},
        )

    assert response.status_code == 413
    assert response.json()["error"]["code"] == "request_too_large"
    assert response.headers["X-Request-ID"]


def test_model_is_loaded_once_and_reused_across_requests(tmp_path: Path) -> None:
    fake = FakePredictor()
    with TestClient(create_app(make_settings(tmp_path), model_service=fake)) as client:
        assert fake.load_calls == 1
        for index in range(3):
            response = client.post(
                "/api/v1/analyze",
                json={"headline": f"Headline {index}", "article": "Article body"},
            )
            assert response.status_code == 200

    assert fake.load_calls == 1
    assert fake.predict_calls == 3
