import {
  AlertTriangle,
  ArrowRight,
  ChevronRight,
  Clock,
  ExternalLink,
  Gauge,
  Layers,
  RefreshCw,
  Server,
  TriangleAlert,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useModel } from '../context/ModelContext';
import {
  cn,
  formatCompactNumber,
  formatCount,
  formatDateTime,
  formatPercent,
} from '../lib/utils';
import type { AnalysisSummary } from '../types/api';
import { AlertBanner } from './Feedback';
import { PredictionBadge } from './Badges';

interface AnalysisListItemProps {
  analysis: AnalysisSummary;
}

export function AnalysisListItem({ analysis }: AnalysisListItemProps) {
  const normalizedConfidence = Math.min(1, Math.max(0, analysis.confidence));

  return (
    <Link
      to={`/analyses/${analysis.analysis_id}`}
      className="group block rounded-xl border border-slate-200/80 bg-white p-4 transition duration-150 hover:border-indigo-200 hover:shadow-card-hover focus-visible:ring-2 focus-visible:ring-indigo-500"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <PredictionBadge label={analysis.predicted_label} size="sm" />
            {analysis.was_truncated && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700 ring-1 ring-inset ring-amber-200">
                <AlertTriangle aria-hidden="true" className="h-3 w-3" />
                Input truncated
              </span>
            )}
          </div>
          <h3 className="mt-2.5 line-clamp-2 font-display text-sm font-semibold leading-snug text-slate-900 transition group-hover:text-indigo-700">
            {analysis.headline}
          </h3>
        </div>
        <ChevronRight
          aria-hidden="true"
          className="mt-1 h-4 w-4 shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-indigo-600"
        />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
        <span className="inline-flex items-center gap-1.5 font-medium text-slate-600">
          <Gauge aria-hidden="true" className="h-3.5 w-3.5" />
          {formatPercent(analysis.confidence)} confidence
        </span>
        <span aria-hidden="true" className="hidden h-1 w-1 rounded-full bg-slate-300 sm:inline-block" />
        <span className="inline-flex items-center gap-1.5">
          <Clock aria-hidden="true" className="h-3.5 w-3.5" />
          {formatDateTime(analysis.created_at)}
        </span>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
        <div
          className={cn(
            'h-full rounded-full transition-[width] duration-500',
            analysis.predicted_label === 'fake' ? 'bg-rose-500' : 'bg-emerald-500',
          )}
          style={{ width: `${normalizedConfidence * 100}%` }}
        />
      </div>
    </Link>
  );
}

function StatTile({
  icon: Icon,
  label,
  value,
  muted,
}: {
  icon: typeof Server;
  label: string;
  value: string;
  muted?: boolean;
}) {
  return (
    <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
      <div className="flex items-center gap-2 text-slate-500">
        <Icon aria-hidden="true" className="h-3.5 w-3.5" />
        <span className="text-[11px] font-semibold uppercase tracking-wider">{label}</span>
      </div>
      <p
        className={cn(
          'mt-1.5 truncate font-display text-sm font-bold',
          muted ? 'text-slate-500' : 'text-slate-900',
        )}
        title={value}
      >
        {value}
      </p>
    </div>
  );
}

interface ModelStatusCardProps {
  className?: string;
}

export function ModelStatusCard({ className }: ModelStatusCardProps) {
  const { model, loading, error, refresh } = useModel();

  if (loading && !model && !error) {
    return (
      <section className={cn('card p-5 sm:p-6', className)} aria-busy="true">
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-2">
            <div className="skeleton h-3 w-24" />
            <div className="skeleton h-6 w-52" />
          </div>
          <div className="skeleton h-8 w-24 rounded-full" />
        </div>
        <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="skeleton h-20 rounded-xl" />
          ))}
        </div>
        <div className="skeleton mt-4 h-4 w-3/4" />
      </section>
    );
  }

  return (
    <section className={cn('card p-5 sm:p-6', className)}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="eyebrow">Local inference</p>
          <h2 className="mt-1 font-display text-lg font-bold text-slate-950">Model status</h2>
        </div>
        <div className="flex items-center gap-2">
          {model?.available ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700 ring-1 ring-inset ring-emerald-200">
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Available
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-700 ring-1 ring-inset ring-amber-200">
              <TriangleAlert aria-hidden="true" className="h-3.5 w-3.5" />
              Unavailable
            </span>
          )}
          <button
            type="button"
            onClick={refresh}
            disabled={loading}
            aria-label="Refresh model status"
            title="Refresh model status"
            className="btn-ghost px-2 py-2"
          >
            <RefreshCw aria-hidden="true" className={cn('h-4 w-4', loading && 'animate-spin')} />
          </button>
        </div>
      </div>

      {error ? (
        <AlertBanner
          variant="error"
          title="Could not reach the API"
          className="mt-4"
          action={
            <button type="button" onClick={refresh} disabled={loading} className="btn-secondary py-2">
              <RefreshCw aria-hidden="true" className={cn('h-4 w-4', loading && 'animate-spin')} />
              Retry connection
            </button>
          }
        >
          {error}
        </AlertBanner>
      ) : model && !model.available ? (
        <div className="mt-4 space-y-4">
          <AlertBanner variant="warning" title="The local model is not ready">
            {model.error || model.detail} Confirm the model files are present and that the backend can load
            them, then refresh this status.
          </AlertBanner>
          <p className="break-all rounded-lg bg-slate-50 px-3 py-2 font-mono text-xs text-slate-500">
            Source: {model.source}
          </p>
        </div>
      ) : model ? (
        <div className="mt-4">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h3 className="font-display text-xl font-bold text-slate-950">{model.name}</h3>
            <span className="rounded-md bg-indigo-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-indigo-700">
              {model.architecture ?? 'Unknown architecture'}
            </span>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">{model.detail}</p>

          <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatTile
              icon={Server}
              label="Device"
              value={model.device ? model.device.toUpperCase() : 'Unavailable'}
              muted={!model.device}
            />
            <StatTile
              icon={Layers}
              label="Parameters"
              value={
                model.parameter_count !== null
                  ? formatCompactNumber(model.parameter_count)
                  : 'Unavailable'
              }
              muted={model.parameter_count === null}
            />
            <StatTile
              icon={Gauge}
              label="Max tokens"
              value={
                model.max_sequence_length !== null ? formatCount(model.max_sequence_length) : 'Unavailable'
              }
              muted={model.max_sequence_length === null}
            />
            <StatTile
              icon={Clock}
              label="Load time"
              value={
                model.technical?.load_time_seconds !== null && model.technical?.load_time_seconds !== undefined
                  ? `${model.technical.load_time_seconds.toFixed(2)}s`
                  : 'Reused (already loaded)'
              }
            />
          </div>

          <div className="mt-4 flex flex-col gap-3 border-t border-slate-100 pt-4 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-slate-600">Label mapping:</span>
              {Object.entries(model.labels).map(([id, name]) => (
                <span
                  key={id}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] text-slate-600"
                >
                  {id}
                  <ArrowRight aria-hidden="true" className="h-3 w-3 text-slate-400" />
                  {name}
                </span>
              ))}
            </div>
            <Link
              to="/about"
              className="inline-flex shrink-0 items-center gap-1 font-semibold text-indigo-600 hover:text-indigo-800"
            >
              Methodology & model details
              <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
            </Link>
          </div>
          <p className="mt-3 break-all font-mono text-[11px] text-slate-400">Source: {model.source}</p>
        </div>
      ) : null}
    </section>
  );
}
