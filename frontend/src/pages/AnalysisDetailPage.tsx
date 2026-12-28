import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Cpu,
  FileSearch,
  Hash,
  Plus,
  ShieldAlert,
} from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { PredictionBadge } from '../components/Badges';
import { ConfidenceRing } from '../components/ConfidenceRing';
import { AlertBanner, EmptyState, ErrorState } from '../components/Feedback';
import { ProbabilityBars } from '../components/ProbabilityBars';
import { api, ApiError, isAbortError } from '../lib/api';
import { cn, formatCount, formatDateTime, formatPercent } from '../lib/utils';
import type { AnalysisResponse } from '../types/api';

interface LoadError {
  message: string;
  status: number;
  code: string;
}

type CopyState = 'idle' | 'copied' | 'failed';

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to the legacy fallback below.
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '0';
    area.style.left = '0';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.focus();
    area.select();
    const succeeded = document.execCommand('copy');
    document.body.removeChild(area);
    return succeeded;
  } catch {
    return false;
  }
}

function BackLink() {
  return (
    <Link
      to="/history"
      className="inline-flex items-center gap-1.5 rounded-lg text-sm font-semibold text-slate-600 transition hover:text-indigo-700"
    >
      <ArrowLeft aria-hidden="true" className="h-4 w-4" />
      Back to history
    </Link>
  );
}

function DetailSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading analysis">
      <div className="card p-5 sm:p-6 lg:p-7">
        <div className="flex flex-col gap-5 md:flex-row md:justify-between">
          <div className="flex-1 space-y-3">
            <div className="flex gap-2">
              <div className="skeleton h-7 w-28 rounded-full" />
              <div className="skeleton h-7 w-40 rounded-full" />
            </div>
            <div className="skeleton h-7 w-11/12" />
            <div className="skeleton h-7 w-2/3" />
            <div className="skeleton h-4 w-full max-w-xl" />
          </div>
          <div className="skeleton h-[144px] w-[144px] shrink-0 self-center rounded-full md:self-start" />
        </div>
        <div className="skeleton mt-5 h-4 w-56" />
      </div>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          <div className="card space-y-4 p-5 sm:p-6">
            <div className="skeleton h-5 w-40" />
            <div className="skeleton h-3 w-full rounded-full" />
            <div className="skeleton h-3 w-full rounded-full" />
          </div>
          <div className="card space-y-3 p-5 sm:p-6">
            <div className="skeleton h-5 w-36" />
            <div className="skeleton h-24 w-full rounded-xl" />
          </div>
        </div>
        <div className="space-y-6">
          <div className="card space-y-3 p-5">
            <div className="skeleton h-5 w-32" />
            {Array.from({ length: 5 }, (_, index) => (
              <div key={index} className="skeleton h-4 w-full" />
            ))}
          </div>
          <div className="card space-y-3 p-5">
            <div className="skeleton h-5 w-28" />
            {Array.from({ length: 4 }, (_, index) => (
              <div key={index} className="skeleton h-4 w-full" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-slate-100 py-2.5 last:border-b-0 last:pb-0">
      <dt className="shrink-0 text-xs font-medium text-slate-500">{label}</dt>
      <dd className="min-w-0 text-right text-xs font-semibold text-slate-800">{children}</dd>
    </div>
  );
}

export default function AnalysisDetailPage() {
  const { analysisId } = useParams<{ analysisId: string }>();
  const [analysis, setAnalysis] = useState<AnalysisResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<LoadError | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [copyState, setCopyState] = useState<CopyState>('idle');
  const copyTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimeoutRef.current !== null) {
        window.clearTimeout(copyTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    setCopyState('idle');
    if (!analysisId) {
      setAnalysis(null);
      setLoading(false);
      setError({ message: 'No analysis ID was provided.', status: 404, code: 'analysis_not_found' });
      return;
    }

    const controller = new AbortController();
    let active = true;
    setLoading(true);
    setError(null);
    setAnalysis(null);

    api
      .getAnalysis(analysisId, controller.signal)
      .then((response) => {
        if (!active) {
          return;
        }
        setAnalysis(response);
      })
      .catch((caught: unknown) => {
        if (!active || isAbortError(caught)) {
          return;
        }
        if (caught instanceof ApiError) {
          setError({ message: caught.message, status: caught.status, code: caught.code });
        } else {
          setError({
            message: 'An unexpected error occurred while loading this analysis.',
            status: 0,
            code: 'unexpected_error',
          });
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [analysisId, reloadKey]);

  const handleCopyId = async () => {
    if (!analysis) {
      return;
    }
    const succeeded = await copyToClipboard(analysis.analysis_id);
    setCopyState(succeeded ? 'copied' : 'failed');
    if (copyTimeoutRef.current !== null) {
      window.clearTimeout(copyTimeoutRef.current);
    }
    copyTimeoutRef.current = window.setTimeout(() => {
      setCopyState('idle');
      copyTimeoutRef.current = null;
    }, 2000);
  };

  if (loading) {
    return (
      <div className="space-y-5">
        <BackLink />
        <DetailSkeleton />
      </div>
    );
  }

  if (error?.status === 404) {
    return (
      <div className="space-y-5">
        <BackLink />
        <div className="card p-5 sm:p-6">
          <EmptyState
            icon={FileSearch}
            title="Analysis not found"
            description={`No stored analysis was found for ID “${analysisId ?? ''}”. It may not exist in this local history, or the link may be incorrect.`}
            action={
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Link to="/history" className="btn-secondary">
                  Back to history
                </Link>
                <Link to="/analyze" className="btn-primary">
                  <Plus aria-hidden="true" className="h-4 w-4" />
                  New analysis
                </Link>
              </div>
            }
          />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-5">
        <BackLink />
        <div className="card p-5 sm:p-6">
          <ErrorState
            title="Unable to load this analysis"
            message={error.message}
            onRetry={() => setReloadKey((value) => value + 1)}
            action={
              <Link to="/history" className="btn-secondary">
                Back to history
              </Link>
            }
          />
        </div>
      </div>
    );
  }

  if (!analysis) {
    return null;
  }

  const isFake = analysis.predicted_label === 'fake';
  const labelToneClass = isFake ? 'text-rose-700' : 'text-emerald-700';
  const labelBgClass = isFake ? 'bg-rose-50 text-rose-700 ring-rose-200' : 'bg-emerald-50 text-emerald-700 ring-emerald-200';
  const model = analysis.model;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <BackLink />
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/history" className="btn-secondary hidden sm:inline-flex">
            Browse history
          </Link>
          <Link to="/analyze" className="btn-primary">
            <Plus aria-hidden="true" className="h-4 w-4" />
            Analyze another
          </Link>
        </div>
      </div>

      <section className="card overflow-hidden animate-fade-up">
        <div className="border-b border-slate-100 bg-gradient-to-br from-white via-white to-indigo-50/60 p-5 sm:p-6 lg:p-7">
          <div className="flex flex-col gap-5 md:flex-row md:items-start md:justify-between">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <PredictionBadge label={analysis.predicted_label} size="lg" prefix="Classified" />
                <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
                  <Clock aria-hidden="true" className="h-3.5 w-3.5" />
                  {formatDateTime(analysis.created_at)}
                </span>
                {analysis.was_truncated && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">
                    <AlertTriangle aria-hidden="true" className="h-3.5 w-3.5" />
                    Input truncated
                  </span>
                )}
              </div>
              <h1 className="mt-4 break-words font-display text-xl font-extrabold leading-snug tracking-tight text-slate-950 sm:text-2xl lg:text-[28px] lg:leading-tight">
                {analysis.headline}
              </h1>
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-[15px]">
                The DistilBERT classifier labeled this submission as{' '}
                <span className={cn('font-bold', labelToneClass)}>{analysis.predicted_label}</span> with{' '}
                <span className="font-semibold text-slate-800">{formatPercent(analysis.confidence)}</span>{' '}
                confidence. This is a statistical model classification, not a verified fact.
              </p>
            </div>
            <div className="flex shrink-0 justify-center md:justify-end">
              <ConfidenceRing
                confidence={analysis.confidence}
                size={148}
                tone={isFake ? 'rose' : 'emerald'}
                label="Confidence"
              />
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 sm:px-6">
          <span className="inline-flex min-w-0 items-center gap-2 text-xs text-slate-500">
            <Hash aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate font-mono text-slate-600">{analysis.analysis_id}</span>
          </span>
          <button
            type="button"
            onClick={handleCopyId}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
            aria-label="Copy analysis ID"
          >
            {copyState === 'copied' ? (
              <Check aria-hidden="true" className="h-3.5 w-3.5 text-emerald-600" />
            ) : (
              <Copy aria-hidden="true" className="h-3.5 w-3.5" />
            )}
            {copyState === 'copied' ? 'Copied' : copyState === 'failed' ? 'Copy failed' : 'Copy ID'}
          </button>
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-6">
          <section className="card p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="eyebrow">Model output</p>
                <h2 className="mt-1 font-display text-lg font-bold text-slate-950">
                  Class probabilities
                </h2>
              </div>
              <span className="rounded-lg bg-indigo-50 px-2.5 py-1 font-mono text-[11px] font-semibold text-indigo-700">
                softmax
              </span>
            </div>
            <div className="mt-5">
              <ProbabilityBars
                fakeProbability={analysis.fake_probability}
                realProbability={analysis.real_probability}
              />
            </div>
            <p className="mt-5 border-t border-slate-100 pt-4 text-xs leading-relaxed text-slate-500">
              These are the model&apos;s softmax outputs for its two labels: fake and real. The
              predicted label is the class with the higher probability, and confidence equals that
              highest probability. High confidence does not guarantee correctness.
            </p>
          </section>

          {analysis.warnings.length > 0 && (
            <section className="space-y-3" aria-label="Analysis warnings">
              {analysis.warnings.map((warning, index) => (
                <AlertBanner key={`${index}-${warning}`} variant="warning" title="Caveat">
                  {warning}
                </AlertBanner>
              ))}
            </section>
          )}

          <section className="card p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="eyebrow">Record content</p>
                <h2 className="mt-1 font-display text-lg font-bold text-slate-950">Submitted text</h2>
              </div>
              <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
                {formatCount(analysis.article.length)} article characters
              </span>
            </div>
            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Headline</p>
              <p className="mt-1.5 break-words font-display text-base font-semibold leading-snug text-slate-900">
                {analysis.headline}
              </p>
              <div className="mt-4 border-t border-slate-200 pt-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Article body
                </p>
                <div className="scrollbar-subtle mt-2 max-h-[26rem] overflow-y-auto whitespace-pre-wrap break-words pr-2 text-sm leading-relaxed text-slate-700">
                  {analysis.article}
                </div>
              </div>
            </div>
          </section>

          <section className="card p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                <ShieldAlert aria-hidden="true" className="h-5 w-5" />
              </span>
              <div>
                <p className="eyebrow text-amber-600">Interpret carefully</p>
                <h2 className="mt-1 font-display text-lg font-bold text-slate-950">
                  Limitations and responsible use
                </h2>
              </div>
            </div>
            <ul className="mt-4 space-y-3">
              {analysis.limitations.map((limitation, index) => (
                <li key={`${index}-${limitation}`} className="flex gap-3 text-sm leading-relaxed text-slate-600">
                  <span
                    aria-hidden="true"
                    className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400"
                  />
                  <span>{limitation}</span>
                </li>
              ))}
            </ul>
            <p className="mt-4 border-t border-slate-100 pt-4 text-xs leading-relaxed text-slate-500">
              FakeGuard does not search the web, verify claims, or assess source credibility. Treat
              this result as one weak signal alongside careful reading and independent sources.
            </p>
          </section>
        </div>

        <aside className="min-w-0 space-y-6">
          <section className="card p-5">
            <p className="eyebrow">Record</p>
            <h2 className="mt-1 font-display text-lg font-bold text-slate-950">Analysis details</h2>
            <dl className="mt-4">
              <DetailRow label="Status">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 ring-1 ring-inset ring-emerald-200">
                  <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5" />
                  Completed
                </span>
              </DetailRow>
              <DetailRow label="Predicted label">
                <span
                  className={cn(
                    'inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold uppercase ring-1 ring-inset',
                    labelBgClass,
                  )}
                >
                  {analysis.predicted_label}
                </span>
              </DetailRow>
              <DetailRow label="Confidence">{formatPercent(analysis.confidence)}</DetailRow>
              <DetailRow label="Stored at">{formatDateTime(analysis.created_at)}</DetailRow>
              <DetailRow label="Tokens used">
                {formatCount(analysis.tokens_used)} / {formatCount(model.max_sequence_length)}
              </DetailRow>
              <DetailRow label="Input truncated">
                {analysis.was_truncated ? (
                  <span className="text-amber-700">Yes</span>
                ) : (
                  <span className="text-emerald-700">No</span>
                )}
              </DetailRow>
              <DetailRow label="Analysis ID">
                <span className="break-all font-mono text-[11px] font-medium text-slate-600">
                  {analysis.analysis_id}
                </span>
              </DetailRow>
            </dl>
          </section>

          <section className="card p-5">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                <Cpu aria-hidden="true" className="h-4 w-4" />
              </span>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
                  Classifier
                </p>
                <h2 className="font-display text-base font-bold leading-tight text-slate-950">
                  Model used
                </h2>
              </div>
            </div>
            <div className="mt-4 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
              <p className="break-words font-display text-sm font-bold text-slate-900">{model.name}</p>
              <p className="mt-1 break-words font-mono text-[11px] text-slate-500">
                {model.architecture}
              </p>
            </div>
            <dl className="mt-4">
              <DetailRow label="Device">{model.device.toUpperCase()}</DetailRow>
              <DetailRow label="Max sequence">
                {formatCount(model.max_sequence_length)} tokens
              </DetailRow>
              <DetailRow label="Labels">
                <span className="flex flex-wrap justify-end gap-1.5">
                  {Object.entries(model.labels).map(([id, name]) => (
                    <span
                      key={id}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[11px] text-slate-600"
                    >
                      {id}
                      <ArrowRight aria-hidden="true" className="h-3 w-3 text-slate-400" />
                      {name}
                    </span>
                  ))}
                </span>
              </DetailRow>
              <DetailRow label="Source">
                <span className="break-all font-mono text-[11px] font-medium text-slate-600">
                  {model.source}
                </span>
              </DetailRow>
            </dl>
            <Link
              to="/about"
              className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-indigo-600 hover:text-indigo-800"
            >
              Model methodology & limits
              <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
            </Link>
          </section>

          <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-5">
            <div className="flex items-start gap-3">
              <ShieldAlert aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600" />
              <div>
                <h2 className="font-display text-sm font-bold text-indigo-950">Not a fact-check</h2>
                <p className="mt-1.5 text-xs leading-relaxed text-indigo-900/85">
                  A model label is not proof. Review the original source, evidence, and context
                  before drawing conclusions about any article.
                </p>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
