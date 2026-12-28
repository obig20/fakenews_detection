import {
  AlertCircle,
  ArrowRight,
  Cpu,
  FileText,
  RotateCcw,
  ScanLine,
  Server,
  ShieldAlert,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { PageHeader } from '../components/PageHeader';
import { AlertBanner, Spinner } from '../components/Feedback';
import { useModel } from '../context/ModelContext';
import { ApiError, api, extractFieldIssues, isAbortError } from '../lib/api';
import { cn, formatCount } from '../lib/utils';

const MAX_HEADLINE_CHARS = 500;
const MAX_ARTICLE_CHARS = 50_000;

interface FieldErrors {
  headline?: string;
  article?: string;
}

const WORKFLOW_STEPS = [
  {
    title: 'Combine the input',
    detail: 'The headline and article body are joined in order as one text input.',
  },
  {
    title: 'Tokenize and truncate',
    detail: 'WordPiece tokenization runs locally, limited to the model’s 512-token window.',
  },
  {
    title: 'Classify with DistilBERT',
    detail: 'A local forward pass produces logits for fake and real, converted to probabilities with softmax.',
  },
  {
    title: 'Store the result',
    detail: 'The prediction, probabilities, and submitted text are saved to local history for review.',
  },
];

export default function AnalyzePage() {
  const navigate = useNavigate();
  const { model, loading: modelLoading, error: modelError, refresh: refreshModel } = useModel();
  const [headline, setHeadline] = useState('');
  const [article, setArticle] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [apiError, setApiError] = useState<ApiError | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const headlineOver = headline.length > MAX_HEADLINE_CHARS;
  const articleOver = article.length > MAX_ARTICLE_CHARS;

  const validate = (): boolean => {
    const next: FieldErrors = {};
    if (!headline.trim()) {
      next.headline = 'Enter a headline.';
    } else if (headline.length > MAX_HEADLINE_CHARS) {
      next.headline = `Headline must be ${formatCount(MAX_HEADLINE_CHARS)} characters or fewer.`;
    }
    if (!article.trim()) {
      next.article = 'Enter the article body.';
    } else if (article.length > MAX_ARTICLE_CHARS) {
      next.article = `Article must be ${formatCount(MAX_ARTICLE_CHARS)} characters or fewer.`;
    }
    setFieldErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleHeadlineChange = (value: string) => {
    setHeadline(value);
    if (fieldErrors.headline) {
      setFieldErrors((previous) => ({ ...previous, headline: undefined }));
    }
    if (apiError) {
      setApiError(null);
    }
  };

  const handleArticleChange = (value: string) => {
    setArticle(value);
    if (fieldErrors.article) {
      setFieldErrors((previous) => ({ ...previous, article: undefined }));
    }
    if (apiError) {
      setApiError(null);
    }
  };

  const handleClear = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setHeadline('');
    setArticle('');
    setFieldErrors({});
    setApiError(null);
    setSubmitting(false);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) {
      return;
    }
    setApiError(null);
    if (!validate()) {
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setSubmitting(true);

    try {
      const result = await api.analyze(
        { headline: headline.trim(), article: article.trim() },
        controller.signal,
      );
      navigate(`/analyses/${encodeURIComponent(result.analysis_id)}`);
    } catch (caught: unknown) {
      if (isAbortError(caught)) {
        return;
      }
      if (caught instanceof ApiError) {
        setApiError(caught);
        const issues = extractFieldIssues(caught.details);
        const nextErrors: FieldErrors = {};
        for (const issue of issues) {
          if (issue.field === 'headline') {
            nextErrors.headline = issue.message;
          } else if (issue.field === 'article') {
            nextErrors.article = issue.message;
          }
        }
        if (Object.keys(nextErrors).length > 0) {
          setFieldErrors((previous) => ({ ...previous, ...nextErrors }));
        }
        if (caught.code === 'input_too_long' && caught.details && typeof caught.details === 'object') {
          const field = (caught.details as { field?: unknown }).field;
          if (field === 'headline') {
            setFieldErrors((previous) => ({ ...previous, headline: caught.message }));
          } else if (field === 'article') {
            setFieldErrors((previous) => ({ ...previous, article: caught.message }));
          }
        }
      } else {
        setApiError(
          new ApiError(
            'An unexpected error occurred while submitting the analysis.',
            0,
            'unexpected_error',
          ),
        );
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      if (!controller.signal.aborted) {
        setSubmitting(false);
      }
    }
  };

  const errorTitle =
    apiError?.code === 'model_unavailable'
      ? 'The model is unavailable'
      : apiError?.code === 'network_error'
        ? 'Backend unreachable'
        : apiError?.code === 'inference_failed'
          ? 'Inference failed'
          : apiError?.code === 'history_write_failed'
            ? 'Result could not be saved'
            : apiError?.code === 'validation_error' || apiError?.code === 'input_too_long'
              ? 'Check the submitted text'
              : 'Analysis failed';

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Analysis workspace"
        title="Analyze a news article"
        description="Paste a headline and article body to get a real prediction from the local DistilBERT classifier. Results are saved to your local history."
      />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <form onSubmit={handleSubmit} noValidate className="card p-5 sm:p-6 lg:p-7" aria-busy={submitting}>
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <FileText aria-hidden="true" className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-display text-lg font-bold text-slate-950">Article input</h2>
              <p className="mt-0.5 text-sm text-slate-500">
                Both fields are required. Supply the article as published, without adding commentary.
              </p>
            </div>
          </div>

          {apiError && (
            <AlertBanner
              variant="error"
              title={errorTitle}
              className="mt-5"
              action={
                apiError.code === 'model_unavailable' ? (
                  <button
                    type="button"
                    onClick={refreshModel}
                    disabled={modelLoading}
                    className="btn-secondary py-2"
                  >
                    Refresh model status
                  </button>
                ) : undefined
              }
            >
              {apiError.message}
              {apiError.status > 0 && (
                <span className="mt-1 block text-xs opacity-75">Error code: {apiError.code}</span>
              )}
            </AlertBanner>
          )}

          <div className="mt-6">
            <div className="flex items-baseline justify-between gap-3">
              <label htmlFor="headline" className="field-label">
                Headline
              </label>
              <span
                className={cn(
                  'text-xs tabular-nums',
                  headlineOver ? 'font-semibold text-rose-600' : 'text-slate-500',
                )}
              >
                {formatCount(headline.length)} / {formatCount(MAX_HEADLINE_CHARS)}
              </span>
            </div>
            <textarea
              id="headline"
              name="headline"
              rows={2}
              value={headline}
              onChange={(event) => handleHeadlineChange(event.target.value)}
              placeholder="e.g., Central bank announces updated interest rate decision"
              aria-invalid={Boolean(fieldErrors.headline)}
              aria-describedby={fieldErrors.headline ? 'headline-error' : 'headline-hint'}
              className={cn(
                'text-input resize-y',
                fieldErrors.headline && 'text-input-error',
                headlineOver && !fieldErrors.headline && 'border-rose-400',
              )}
            />
            <div className="mt-1.5 flex items-start justify-between gap-3">
              <p id="headline-hint" className="text-xs text-slate-500">
                The article title or main claim as written.
              </p>
              {fieldErrors.headline && (
                <p
                  id="headline-error"
                  role="alert"
                  className="flex items-center gap-1.5 text-xs font-semibold text-rose-600"
                >
                  <AlertCircle aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                  {fieldErrors.headline}
                </p>
              )}
            </div>
          </div>

          <div className="mt-5">
            <div className="flex items-baseline justify-between gap-3">
              <label htmlFor="article" className="field-label">
                Article body
              </label>
              <span
                className={cn(
                  'text-xs tabular-nums',
                  articleOver ? 'font-semibold text-rose-600' : 'text-slate-500',
                )}
              >
                {formatCount(article.length)} / {formatCount(MAX_ARTICLE_CHARS)}
              </span>
            </div>
            <textarea
              id="article"
              name="article"
              rows={14}
              value={article}
              onChange={(event) => handleArticleChange(event.target.value)}
              placeholder="Paste the full article text here…"
              aria-invalid={Boolean(fieldErrors.article)}
              aria-describedby={fieldErrors.article ? 'article-error' : 'article-hint'}
              className={cn(
                'text-input min-h-[260px] resize-y leading-relaxed',
                fieldErrors.article && 'text-input-error',
                articleOver && !fieldErrors.article && 'border-rose-400',
              )}
            />
            <div className="mt-1.5 flex flex-col gap-1.5 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
              <p id="article-hint" className="text-xs leading-relaxed text-slate-500">
                Include the full article for best results. The model reads at most 512 WordPiece tokens;
                longer submissions are truncated and flagged after analysis.
              </p>
              {fieldErrors.article && (
                <p
                  id="article-error"
                  role="alert"
                  className="flex shrink-0 items-center gap-1.5 text-xs font-semibold text-rose-600"
                >
                  <AlertCircle aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                  {fieldErrors.article}
                </p>
              )}
            </div>
          </div>

          <div className="mt-6 flex flex-col-reverse gap-4 border-t border-slate-100 pt-5 sm:flex-row sm:items-center sm:justify-between">
            <p className="max-w-md text-xs leading-relaxed text-slate-500">
              The analysis runs on the local backend and is stored in local history. Model output is a
              statistical signal, not a fact-check verdict.
            </p>
            <div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">
              <button
                type="button"
                onClick={handleClear}
                disabled={submitting || (!headline && !article)}
                className="btn-secondary"
              >
                <RotateCcw aria-hidden="true" className="h-4 w-4" />
                Clear
              </button>
              <button type="submit" disabled={submitting} className="btn-primary min-w-[164px]">
                {submitting ? (
                  <>
                    <Spinner className="h-4 w-4" />
                    Analyzing…
                  </>
                ) : (
                  <>
                    Analyze article
                    <ArrowRight aria-hidden="true" className="h-4 w-4" />
                  </>
                )}
              </button>
            </div>
          </div>
          <p role="status" aria-live="polite" className="sr-only">
            {submitting ? 'Running local DistilBERT inference. Please wait.' : ''}
          </p>
        </form>

        <aside className="space-y-5">
          <section className="card p-5">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                <ScanLine aria-hidden="true" className="h-4 w-4" />
              </span>
              <h2 className="font-display text-base font-bold text-slate-950">How it works</h2>
            </div>
            <ol className="mt-4 space-y-4">
              {WORKFLOW_STEPS.map((step, index) => (
                <li key={step.title} className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-50 font-display text-xs font-bold text-indigo-700 ring-1 ring-inset ring-indigo-100">
                    {index + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-800">{step.title}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-500">{step.detail}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <section className="card p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                  <Cpu aria-hidden="true" className="h-4 w-4" />
                </span>
                <h2 className="font-display text-base font-bold text-slate-950">Local model</h2>
              </div>
              {model?.available ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 ring-1 ring-inset ring-emerald-200">
                  <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  Ready
                </span>
              ) : modelLoading ? (
                <Spinner className="h-4 w-4 text-slate-400" />
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-700 ring-1 ring-inset ring-amber-200">
                  Unavailable
                </span>
              )}
            </div>

            {modelLoading && !model && !modelError ? (
              <div className="mt-4 space-y-2" aria-busy="true">
                <div className="skeleton h-4 w-40" />
                <div className="skeleton h-3 w-52" />
                <div className="skeleton h-3 w-32" />
              </div>
            ) : modelError ? (
              <AlertBanner
                variant="error"
                title="Could not reach the API"
                className="mt-4"
                action={
                  <button type="button" onClick={refreshModel} className="btn-secondary py-2">
                    Retry connection
                  </button>
                }
              >
                {modelError}
              </AlertBanner>
            ) : model?.available ? (
              <div className="mt-4">
                <p className="font-display text-sm font-bold text-slate-900">{model.name}</p>
                <p className="mt-0.5 break-words font-mono text-[11px] text-slate-500">
                  {model.architecture ?? 'DistilBERT classifier'}
                </p>
                <dl className="mt-3.5 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-3">
                    <dt className="flex items-center gap-1.5 text-slate-500">
                      <Server aria-hidden="true" className="h-3.5 w-3.5" />
                      Device
                    </dt>
                    <dd className="font-semibold text-slate-700">
                      {model.device?.toUpperCase() ?? 'Unknown'}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-slate-500">Token limit</dt>
                    <dd className="font-semibold text-slate-700">
                      {model.max_sequence_length ?? 'Unknown'}
                    </dd>
                  </div>
                  <div className="flex items-start justify-between gap-3">
                    <dt className="shrink-0 text-slate-500">Source</dt>
                    <dd className="min-w-0 break-all text-right font-mono text-[11px] text-slate-600">
                      {model.source}
                    </dd>
                  </div>
                </dl>
                <Link
                  to="/about"
                  className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-indigo-600 hover:text-indigo-800"
                >
                  Model details & methodology
                  <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
                </Link>
              </div>
            ) : (
              <div className="mt-4">
                <AlertBanner variant="warning" title="The classifier is not ready">
                  {model?.error || model?.detail || 'The local model could not be loaded.'}
                </AlertBanner>
                <button type="button" onClick={refreshModel} className="btn-secondary mt-3 py-2">
                  Refresh model status
                </button>
              </div>
            )}
          </section>

          <div className="rounded-2xl border border-amber-200/80 bg-amber-50/80 p-5">
            <div className="flex items-start gap-3">
              <ShieldAlert aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
              <div>
                <h2 className="font-display text-sm font-bold text-amber-950">Use responsibly</h2>
                <p className="mt-1.5 text-xs leading-relaxed text-amber-900/90">
                  FakeGuard does not search the web or verify facts. A label reflects learned text
                  patterns and can be wrong, especially for unfamiliar topics or truncated inputs.
                  Never treat a single prediction as proof of truth or falsehood.
                </p>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
