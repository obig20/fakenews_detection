# FakeGuard

FakeGuard is a local full-stack workspace around an existing DistilBERT sequence-classification model for news-like text. It provides a FastAPI backend for real local inference and history storage, and a React + TypeScript frontend for analyzing articles, reviewing predictions, and inspecting stored analyses.

> **Classification, not verification.** FakeGuard produces a statistical label from patterns learned by a local model. It does not search the web, verify claims, assess source credibility, or prove that an article is true or false. High confidence does not guarantee correctness, and no accuracy metrics are claimed because none were included with the local model artifact.

## The existing model artifact

The original pre-trained model directory is used as-is and is never modified, renamed, overwritten, or retrained:

```
saved_fake_news_model/
  config.json
  model.safetensors
  tokenizer.json
  tokenizer_config.json
  training_args.bin
```

Verified properties of the local artifact:

| Property | Value |
| --- | --- |
| Architecture | `DistilBertForSequenceClassification` |
| Task head | Binary sequence classification (single input) |
| Label mapping | `0 → fake`, `1 → real` |
| Transformer layers | 6 |
| Hidden size | 768 |
| Attention heads | 12 |
| Vocabulary size | 28,996 (WordPiece) |
| Max sequence length | 512 tokens |
| Tensor dtype | float32 |
| Parameters | 65,783,042 |
| Device policy | CPU by default; CUDA only when available and configured as `auto`/`cuda` |

The backend loads the tokenizer and weights once from local files only and reuses them for every prediction. `training_args.bin` is left untouched and is never unpickled by the application.

Original artifact SHA-256 checksums (verified unchanged after development and testing):

| File | SHA-256 |
| --- | --- |
| `config.json` | `FF186C3053265F753488E420D603C527F7C922A94197C54085A640066837D4C7` |
| `model.safetensors` | `0C90719EDE0592C7A30B844A8A08D09504B8F054CB005E298D8FDD1A5410D612` |
| `tokenizer.json` | `343989712A36CD8B253EFEAF8BAF6A08B9D2583F78E395E83832E8EE9F8D8EE1` |
| `tokenizer_config.json` | `290B2A34BF79F18FF85E86034C80927F6A8D8BF003B9AF418B08073964BFF839` |
| `training_args.bin` | `7941AE868AF38785A1202B2EDE7F15181097AF9F9D1D481F1B38161E4103468A` |

## Features

- **Dashboard** — live model status from the backend, aggregate classification counts, donut chart of stored label mix, and a bar chart of recent model confidence scores. Charts render only from real stored analyses; there is no seeded or demo data.
- **Analyze workspace** — headline and article form with character counters, client-side checks, server error mapping, local inference, and automatic redirect to the saved result.
- **Result detail** — predicted label, circular confidence indicator, fake/real softmax probabilities, truncation/low-confidence warnings, submitted text, model details, analysis record, limitations, and a copyable analysis ID.
- **History** — backend-backed search (headline, article, ID, label, model name), label filters, pagination, refresh, and clear empty/error states.
- **About & methodology** — actual model metadata and runtime versions from `/api/v1/model`, explanation of the DistilBERT pipeline, scope and exclusions, and a responsible-use statement.
- **Responsive and accessible** — desktop sidebar plus mobile drawer navigation, labeled controls, keyboard focus styles, reduced-motion support, no horizontal overflow at 390 px.
- **Local-first** — history is stored in a local JSON file with atomic writes and locking; article text is never sent to external services.

## Project structure

```
.
├── backend/
│   ├── app/
│   │   ├── api/routes/          # health, model, analyses endpoints
│   │   ├── core/                # settings, errors, request middleware, logging
│   │   ├── models/schemas.py    # request/response contracts
│   │   ├── services/            # model loading, analysis orchestration, history store
│   │   └── main.py              # FastAPI application factory
│   └── tests/                   # service, API, and real-model tests
├── frontend/
│   ├── src/
│   │   ├── components/          # shell, charts, result widgets, feedback
│   │   ├── context/             # model status provider
│   │   ├── lib/                 # typed API client and formatting helpers
│   │   ├── pages/               # Dashboard, Analyze, Detail, History, About, 404
│   │   └── types/               # API TypeScript types
│   └── package.json
├── saved_fake_news_model/       # original artifact (read-only; never modified)
├── .env.example                 # backend configuration template
├── requirements.txt
├── pyproject.toml
└── README.md
```

## Requirements

- Windows PowerShell (commands below use PowerShell syntax; the stack itself is cross-platform)
- Python 3.12
- Node.js 20+ and npm
- The existing `saved_fake_news_model/` artifact in the project root

## Setup and running

### 1. Backend

A working virtual environment already exists at `.venv/`. To recreate it from scratch:

```powershell
uv venv --python 3.12 .venv
uv pip install --python .venv\Scripts\python.exe -r requirements.txt
```

Optional configuration: copy `.env.example` to `.env` and adjust values. Defaults already point at the local model (`saved_fake_news_model`), write history to `data/analyses.json`, bind to `127.0.0.1:8000`, and allow the Vite dev/preview origins.

Start the API from the project root:

```powershell
.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000
```

Optional fully offline environment variables (the loader already uses local files only):

```powershell
$env:HF_HUB_OFFLINE = "1"
$env:TRANSFORMERS_OFFLINE = "1"
```

Useful URLs once running:

- API root: `http://127.0.0.1:8000/`
- Health: `http://127.0.0.1:8000/api/v1/health`
- Model status: `http://127.0.0.1:8000/api/v1/model`
- Swagger UI: `http://127.0.0.1:8000/docs`

### 2. Frontend

In a second terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open `http://127.0.0.1:5173`.

The frontend reads the API base URL from `VITE_API_BASE_URL` and defaults to `http://127.0.0.1:8000/api/v1`. See `frontend/.env.example`. Changes to env values require restarting Vite or rebuilding.

Production build and local preview:

```powershell
cd frontend
npm run typecheck
npm run build
npm run preview
```

Preview runs at `http://127.0.0.1:4173`.

## API reference

All endpoints are under `/api/v1` and return JSON. Errors use a consistent envelope:

```json
{ "error": { "code": "validation_error", "message": "Request validation failed.", "details": { "errors": [] } } }
```

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/health` | Service and model availability (`ok` or `degraded`) |
| `GET` | `/model` | Model architecture, label mapping, device, parameter count, source label, and technical metadata/dependency versions |
| `POST` | `/analyze` | Classify a headline and article; saves the completed analysis to history |
| `GET` | `/analyses` | List stored analyses; supports `limit` (1–100), `offset`, `q`, and `label=fake|real` |
| `GET` | `/analyses/{analysis_id}` | Fetch one stored analysis |

`POST /analyze` request body:

```json
{
  "headline": "Headline text",
  "article": "Full article body text"
}
```

Input limits: headline up to 500 characters, article up to 50,000 characters, request body up to 1 MiB. Blank input is rejected with HTTP 422. If the model cannot be loaded, `/analyze` returns HTTP 503 with `model_unavailable` and does not fabricate a prediction.

Pipeline details:

1. Headline and article are trimmed and combined as `headline + "\n\n" + article`.
2. The local WordPiece tokenizer encodes the text; input beyond the model's 512-token limit is truncated and the result is flagged with `was_truncated: true` and a warning.
3. One local forward pass produces two logits, mapped as index `0 → fake`, index `1 → real`.
4. Softmax converts logits into `fake_probability` and `real_probability`. The predicted label is the higher-probability class; `confidence` equals that probability.
5. A confidence below `0.65` (configurable via `LOW_CONFIDENCE_THRESHOLD`) adds a near-boundary warning.
6. The record is appended to the local JSON history with atomic writes.

## Configuration

Backend settings are loaded from environment variables and optional `.env` (see `.env.example`):

| Variable | Default | Notes |
| --- | --- | --- |
| `APP_NAME` | `FakeGuard` | Service name |
| `APP_ENV` | `development` | `production` disables Swagger/ReDoc routes |
| `APP_HOST` / `APP_PORT` | `127.0.0.1` / `8000` | Used when launching with Uvicorn config; CLI flags override |
| `LOG_LEVEL` | `INFO` | Structured JSON logs |
| `CORS_ORIGINS` | Vite dev + preview origins | Comma-separated allowed origins |
| `MODEL_DIR` | `saved_fake_news_model` | Relative paths resolve from project root; never modified |
| `MODEL_DISPLAY_NAME` | `FakeGuard DistilBERT Classifier` | Display name in API responses |
| `MODEL_DEVICE` | `auto` | `auto`, `cpu`, or `cuda`; falls back to CPU if CUDA is unavailable |
| `MAX_REQUEST_BYTES` | `1048576` | Requests larger than this return HTTP 413 |
| `MAX_HEADLINE_CHARS` | `500` | Headline limit |
| `MAX_ARTICLE_CHARS` | `50000` | Article limit |
| `LOW_CONFIDENCE_THRESHOLD` | `0.65` | Adds uncertainty warning below this confidence |
| `HISTORY_PATH` | `./data/analyses.json` | Resolved from project root |
| `HISTORY_MAX_ITEMS` | `1000` | Oldest records are trimmed beyond this cap |

Frontend configuration:

| Variable | Default | Notes |
| --- | --- | --- |
| `VITE_API_BASE_URL` | `http://127.0.0.1:8000/api/v1` | Base URL of the FastAPI `/api/v1` API |

## Tests and verification

Run the backend test suite (covers services, API behavior, and real inference with the local DistilBERT model):

```powershell
$env:HF_HUB_OFFLINE = "1"
$env:TRANSFORMERS_OFFLINE = "1"
.venv\Scripts\python.exe -m pytest -q
```

Run backend lint:

```powershell
.venv\Scripts\ruff.exe check backend
```

Run frontend checks:

```powershell
cd frontend
npm run typecheck
npm run build
```

The project was verified with:

- 28 backend tests passing (including real-model fake/real inference, truncation, and end-to-end API calls)
- Ruff checks passing
- Frontend TypeScript check and production build passing
- A headless Chrome end-to-end pass covering dashboard counts/charts, form validation, real analysis submission, result display, copy ID, history search/filter/pagination, About page, 404 states, and mobile layouts at 390 px with no horizontal overflow
- All five original model files matching their baseline SHA-256 checksums above

## Scope and limitations

- **No fact verification.** The classifier reads only the submitted text. It does not browse the web, retrieve evidence, check claims, or score publisher credibility.
- **No accuracy claims.** Training data, dataset splits, calibration, and evaluation metrics were not provided with the local model directory. Out-of-domain performance is unknown, and no accuracy, precision, recall, or F1 numbers are reported.
- **Truncation.** Only the first 512 WordPiece tokens of the combined headline and article are analyzed. Important context at the end of long articles is ignored and the result is flagged.
- **Statistical signal only.** A label can be wrong even at high confidence. Do not use a single prediction to make decisions about people, publishers, or public claims without independent verification.
- **No training or retraining.** The original artifact is never modified. Training scripts, distillation, and evaluation tooling are out of scope.
- **Not included:** TF-IDF/baseline experiments, retrieval/NLI pipelines, Flutter/mobile apps, external or paid AI APIs, and automated GitHub operations.
