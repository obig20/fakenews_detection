import {
  ArrowRight,
  Ban,
  BookOpen,
  CheckCircle2,
  Cpu,
  Database,
  ExternalLink,
  FileSearch,
  Layers,
  RefreshCw,
  ShieldAlert,
  SlidersHorizontal,
  Terminal,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { AlertBanner } from '../components/Feedback';
import { PageHeader } from '../components/PageHeader';
import { useModel } from '../context/ModelContext';
import { API_DOCS_URL } from '../lib/api';
import { cn, formatCompactNumber, formatCount } from '../lib/utils';

const SCOPE_INCLUDES = [
  'Classify a headline and article body with the local DistilBERT sequence classifier.',
  'Return fake and real probabilities, the highest-probability label, and a confidence score.',
  'Persist completed analyses in local JSON history so they can be searched, filtered, and revisited.',
  'Surface truncation and low-confidence warnings alongside every result.',
  'Expose model metadata and runtime versions through a local API.',
];

const SCOPE_EXCLUDES = [
  'Searching the web, retrieving evidence, or checking claims against external sources.',
  'Assessing the credibility of a publisher, author, or website.',
  'Proving that an article is factually true or false.',
  'Providing training code, retraining the classifier, or reporting evaluation metrics that were not included with the artifact.',
  'Sending article text to third-party or paid APIs.',
];

const LIMITATIONS = [
  'This is a machine-learning classification based on learned text patterns, not independent fact-checking or proof that an article is true or false.',
  'The model evaluates only the submitted headline and article text; it does not search external sources, verify claims, or assess source credibility.',
  'Training data, model provenance, calibration, and evaluation metrics were not included with the local model directory, so out-of-domain performance is unknown.',
  'The classifier processes at most 512 WordPiece tokens; longer submissions are truncated and the end of the text is not analyzed.',
];

const API_ENDPOINTS = [
  { method: 'GET', path: '/api/v1/health', detail: 'API and model availability' },
  { method: 'GET', path: '/api/v1/model', detail: 'Loaded model metadata and technical details' },
  { method: 'POST', path: '/api/v1/analyze', detail: 'Classify a headline and article; saves the result' },
  { method: 'GET', path: '/api/v1/analyses', detail: 'Search, filter, and paginate stored analyses' },
  { method: 'GET', path: '/api/v1/analyses/{id}', detail: 'Fetch one stored analysis' },
];

function SpecRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-slate-100 py-2.5 last:border-b-0 last:pb-0">
      <dt className="shrink-0 text-xs text-slate-500">{label}</dt>
      <dd className="min-w-0 break-words text-right text-xs font-semibold text-slate-800">{value}</dd>
    </div>
  );
}

function ModelArtifactCard() {
  const { model, loading, error, refresh } = useModel();

  return (
    <section className="card p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
            <Cpu aria-hidden="true" className="h-5 w-5" />
          </span>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
              Local artifact
            </p>
            <h2 className="font-display text-base font-bold leading-tight text-slate-950">
              Model details
            </h2>
          </div>
        </div>
        <button
          type="button"
          onClick={refresh}
          disabled={loading}
          aria-label="Refresh model status"
          title="Refresh model status"
          className="btn-ghost px-2 py-1.5"
        >
          <RefreshCw aria-hidden="true" className={cn('h-4 w-4', loading && 'animate-spin')} />
        </button>
      </div>

      {loading && !model && !error ? (
        <div className="mt-4 space-y-3" aria-busy="true">
          <div className="skeleton h-5 w-44" />
          <div className="skeleton h-3 w-32" />
          <div className="skeleton h-40 w-full rounded-xl" />
        </div>
      ) : error ? (
        <AlertBanner
          variant="error"
          title="Could not reach the API"
          className="mt-4"
          action={
            <button type="button" onClick={refresh} className="btn-secondary py-2">
              <RefreshCw aria-hidden="true" className="h-4 w-4" />
              Retry connection
            </button>
          }
        >
          {error}
        </AlertBanner>
      ) : model && !model.available ? (
        <div className="mt-4">
          <AlertBanner variant="warning" title="The local model is unavailable">
            {model.error || model.detail} Check the model files and backend configuration, then refresh.
          </AlertBanner>
          <SpecRow label="Source" value={model.source} />
        </div>
      ) : model ? (
        <div className="mt-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 ring-1 ring-inset ring-emerald-200">
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Loaded
            </span>
            <span className="rounded-md bg-indigo-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-indigo-700">
              {model.architecture ?? 'Architecture not reported'}
            </span>
          </div>
          <p className="mt-2.5 break-words font-display text-base font-bold text-slate-900">
            {model.name}
          </p>
          <dl className="mt-4">
            <SpecRow
              label="Parameters"
              value={
                model.parameter_count !== null
                  ? `${formatCompactNumber(model.parameter_count)} (${formatCount(model.parameter_count)})`
                  : 'Not reported'
              }
            />
            <SpecRow
              label="Max sequence"
              value={
                model.max_sequence_length !== null
                  ? `${formatCount(model.max_sequence_length)} tokens`
                  : 'Not reported'
              }
            />
            <SpecRow label="Device" value={model.device?.toUpperCase() ?? 'Not reported'} />
            <SpecRow
              label="Transformer layers"
              value={
                model.technical?.num_hidden_layers != null
                  ? String(model.technical.num_hidden_layers)
                  : 'Not reported'
              }
            />
            <SpecRow
              label="Attention heads"
              value={
                model.technical?.num_attention_heads != null
                  ? String(model.technical.num_attention_heads)
                  : 'Not reported'
              }
            />
            <SpecRow
              label="Hidden size"
              value={
                model.technical?.hidden_size != null
                  ? formatCount(model.technical.hidden_size)
                  : 'Not reported'
              }
            />
            <SpecRow
              label="Vocabulary size"
              value={
                model.technical?.vocab_size != null
                  ? formatCount(model.technical.vocab_size)
                  : 'Not reported'
              }
            />
            <SpecRow label="Tensor dtype" value={model.technical?.dtype ?? 'Not reported'} />
            <SpecRow
              label="Label mapping"
              value={
                Object.keys(model.labels).length > 0
                  ? Object.entries(model.labels)
                      .map(([id, name]) => `${id} → ${name}`)
                      .join(', ')
                  : 'Not reported'
              }
            />
            <SpecRow label="Source" value={model.source} />
          </dl>

          <div className="mt-4 border-t border-slate-100 pt-4">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
              Runtime dependencies
            </p>
            <dl className="mt-2">
              {model.technical && Object.keys(model.technical.dependencies).length > 0 ? (
                Object.entries(model.technical.dependencies).map(([name, version]) => (
                  <SpecRow key={name} label={name} value={version || 'Not reported'} />
                ))
              ) : (
                <p className="text-xs text-slate-500">Not reported by the model endpoint.</p>
              )}
            </dl>
          </div>
        </div>
      ) : null}
    </section>
  );
}

export default function AboutPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Reference"
        title="About & methodology"
        description="What FakeGuard does, how the local DistilBERT model turns text into a label, and where the limits are."
        actions={
          <>
            <a
              href={API_DOCS_URL}
              target="_blank"
              rel="noreferrer"
              className="btn-secondary"
            >
              <Terminal aria-hidden="true" className="h-4 w-4" />
              API docs
              <ExternalLink aria-hidden="true" className="h-3.5 w-3.5 opacity-70" />
            </a>
            <Link to="/analyze" className="btn-primary">
              <FileSearch aria-hidden="true" className="h-4 w-4" />
              Try an analysis
            </Link>
          </>
        }
      />

      <AlertBanner variant="warning" title="Classification, not verification" className="animate-fade-up">
        FakeGuard produces a statistical label from patterns learned by a local model. It does not
        search for evidence or decide whether a claim is true. Treat every result as one signal among
        many, not as a verdict.
      </AlertBanner>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-6">
          <section className="card p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                <BookOpen aria-hidden="true" className="h-5 w-5" />
              </span>
              <div>
                <p className="eyebrow">Purpose</p>
                <h2 className="mt-1 font-display text-xl font-bold text-slate-950">
                  What FakeGuard is — and is not
                </h2>
              </div>
            </div>
            <p className="mt-4 text-sm leading-relaxed text-slate-600">
              FakeGuard is a local news-classification workspace built around a fine-tuned DistilBERT
              sequence-classification artifact. It accepts a headline and article body, runs one
              forward pass on your machine, converts the model&apos;s logits into probabilities, and
              saves the result to local history.
            </p>
            <div className="mt-5 grid gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-4">
                <h3 className="flex items-center gap-2 font-display text-sm font-bold text-emerald-950">
                  <CheckCircle2 aria-hidden="true" className="h-4 w-4 text-emerald-600" />
                  In scope
                </h3>
                <ul className="mt-3 space-y-2.5">
                  {SCOPE_INCLUDES.map((item) => (
                    <li key={item} className="flex gap-2.5 text-xs leading-relaxed text-emerald-950/80">
                      <span aria-hidden="true" className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-emerald-500" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <h3 className="flex items-center gap-2 font-display text-sm font-bold text-slate-900">
                  <Ban aria-hidden="true" className="h-4 w-4 text-slate-500" />
                  Not in scope
                </h3>
                <ul className="mt-3 space-y-2.5">
                  {SCOPE_EXCLUDES.map((item) => (
                    <li key={item} className="flex gap-2.5 text-xs leading-relaxed text-slate-600">
                      <span aria-hidden="true" className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-slate-400" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </section>

          <section className="card p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                <SlidersHorizontal aria-hidden="true" className="h-5 w-5" />
              </span>
              <div>
                <p className="eyebrow">Pipeline</p>
                <h2 className="mt-1 font-display text-xl font-bold text-slate-950">
                  How classification works
                </h2>
              </div>
            </div>

            <ol className="mt-5 space-y-5">
              <li className="flex gap-4">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-indigo-50 font-display text-xs font-bold text-indigo-700 ring-1 ring-inset ring-indigo-100">
                  1
                </span>
                <div>
                  <h3 className="font-display text-sm font-bold text-slate-900">Compose one input</h3>
                  <p className="mt-1 text-sm leading-relaxed text-slate-600">
                    The trimmed headline and body are joined with a blank line between them and passed
                    as a single text sequence to the model.
                  </p>
                </div>
              </li>
              <li className="flex gap-4">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-indigo-50 font-display text-xs font-bold text-indigo-700 ring-1 ring-inset ring-indigo-100">
                  2
                </span>
                <div>
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    Tokenize with a local WordPiece tokenizer
                  </h3>
                  <p className="mt-1 text-sm leading-relaxed text-slate-600">
                    Text is converted into word pieces with special tokens. The sequence is capped at
                    the model&apos;s 512-token limit; if the combined input is longer, the end is
                    cut off and the analysis is flagged as truncated.
                  </p>
                </div>
              </li>
              <li className="flex gap-4">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-indigo-50 font-display text-xs font-bold text-indigo-700 ring-1 ring-inset ring-indigo-100">
                  3
                </span>
                <div>
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    Run DistilBERT locally
                  </h3>
                  <p className="mt-1 text-sm leading-relaxed text-slate-600">
                    DistilBERT is a compact transformer encoder produced by distilling BERT. The local
                    model is loaded once at backend startup and reused for each request, on CPU by
                    default or CUDA when available. Input text never leaves the machine.
                  </p>
                </div>
              </li>
              <li className="flex gap-4">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-indigo-50 font-display text-xs font-bold text-indigo-700 ring-1 ring-inset ring-indigo-100">
                  4
                </span>
                <div>
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    Convert logits to label and confidence
                  </h3>
                  <p className="mt-1 text-sm leading-relaxed text-slate-600">
                    The classifier outputs two logits, mapped as index 0 → fake and index 1 → real.
                    A softmax produces the two probabilities; the higher-probability class is the
                    predicted label and its probability is reported as confidence.
                  </p>
                </div>
              </li>
              <li className="flex gap-4">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-indigo-50 font-display text-xs font-bold text-indigo-700 ring-1 ring-inset ring-indigo-100">
                  5
                </span>
                <div>
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    Store the record and caveats
                  </h3>
                  <p className="mt-1 text-sm leading-relaxed text-slate-600">
                    The backend writes the headline, article, prediction, probabilities, model summary,
                    token count, and warnings to a local JSON history file. Truncated inputs and
                    confidences below the configured threshold receive explicit caveats.
                  </p>
                </div>
              </li>
            </ol>
          </section>

          <section className="card p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                <ShieldAlert aria-hidden="true" className="h-5 w-5" />
              </span>
              <div>
                <p className="eyebrow text-amber-600">Caveats</p>
                <h2 className="mt-1 font-display text-xl font-bold text-slate-950">
                  Limitations & responsible use
                </h2>
              </div>
            </div>
            <ul className="mt-4 space-y-3">
              {LIMITATIONS.map((limitation) => (
                <li key={limitation} className="flex gap-3 text-sm leading-relaxed text-slate-600">
                  <span aria-hidden="true" className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                  <span>{limitation}</span>
                </li>
              ))}
            </ul>
            <div className="mt-5 rounded-xl border border-amber-200/80 bg-amber-50/70 p-4 text-sm leading-relaxed text-amber-950/85">
              <p className="font-semibold text-amber-950">No reported accuracy claims</p>
              <p className="mt-1 text-xs leading-relaxed">
                No test-set metrics, calibration analysis, or dataset provenance were included with
                the local model directory. FakeGuard therefore does not advertise accuracy,
                precision, recall, or F1 scores, and out-of-domain behavior should be treated as
                unknown. Do not use a single prediction to make decisions about people, publishers,
                or public claims without independent verification.
              </p>
            </div>
          </section>

          <section className="card p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                <Database aria-hidden="true" className="h-5 w-5" />
              </span>
              <div>
                <p className="eyebrow">Architecture</p>
                <h2 className="mt-1 font-display text-xl font-bold text-slate-950">
                  Local API & storage
                </h2>
              </div>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              The FastAPI backend exposes versioned JSON endpoints under{' '}
              <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-700">
                /api/v1
              </code>
              . History is stored in a local JSON file with atomic writes; nothing is sent to a
              remote service. Interactive OpenAPI documentation is available at{' '}
              <a
                href={API_DOCS_URL}
                target="_blank"
                rel="noreferrer"
                className="font-semibold text-indigo-600 underline decoration-indigo-200 underline-offset-2 hover:text-indigo-800"
              >
                /docs
              </a>
              .
            </p>
            <div className="mt-4 overflow-hidden rounded-xl border border-slate-200">
              {API_ENDPOINTS.map((endpoint) => (
                <div
                  key={`${endpoint.method}-${endpoint.path}`}
                  className="flex flex-col gap-1 border-b border-slate-100 bg-white px-3.5 py-2.5 last:border-b-0 sm:flex-row sm:items-center sm:gap-3"
                >
                  <span
                    className={cn(
                      'inline-flex w-fit shrink-0 rounded-md px-2 py-0.5 font-mono text-[10px] font-bold uppercase',
                      endpoint.method === 'POST'
                        ? 'bg-indigo-50 text-indigo-700'
                        : 'bg-slate-100 text-slate-600',
                    )}
                  >
                    {endpoint.method}
                  </span>
                  <code className="shrink-0 font-mono text-xs font-semibold text-slate-800">
                    {endpoint.path}
                  </code>
                  <span className="text-xs text-slate-500 sm:ml-auto sm:text-right">
                    {endpoint.detail}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>

        <aside className="min-w-0 space-y-6">
          <ModelArtifactCard />

          <section className="card p-5">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                <Layers aria-hidden="true" className="h-4 w-4" />
              </span>
              <h2 className="font-display text-base font-bold text-slate-950">Technology stack</h2>
            </div>
            <ul className="mt-3.5 space-y-2 text-xs leading-relaxed text-slate-600">
              <li>
                <span className="font-semibold text-slate-800">Model runtime:</span> PyTorch,
                Hugging Face Transformers, and a local safetensors checkpoint.
              </li>
              <li>
                <span className="font-semibold text-slate-800">Backend:</span> FastAPI with Pydantic
                validation, structured JSON logging, and atomic local JSON storage.
              </li>
              <li>
                <span className="font-semibold text-slate-800">Frontend:</span> React, TypeScript,
                Vite, Tailwind CSS, Lucide icons, and Recharts.
              </li>
            </ul>
            <div className="mt-4 flex flex-wrap gap-2">
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
                Local inference
              </span>
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
                No external AI APIs
              </span>
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
                CPU by default
              </span>
            </div>
          </section>

          <section className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-5">
            <div className="flex items-start gap-3">
              <ShieldAlert aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600" />
              <div>
                <h2 className="font-display text-sm font-bold text-indigo-950">Research & education</h2>
                <p className="mt-1.5 text-xs leading-relaxed text-indigo-900/85">
                  This workspace is intended for exploring how a transformer classifier behaves on
                  news-like text. It is not a newsroom verification tool, a moderation system, or
                  legal advice.
                </p>
                <Link
                  to="/analyze"
                  className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-indigo-700 hover:text-indigo-900"
                >
                  Run an analysis
                  <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
