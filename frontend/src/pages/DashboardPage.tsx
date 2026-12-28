import {
  AlertTriangle,
  ArrowRight,
  CircleDot,
  Cpu,
  Database,
  FileSearch,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnalysisListItem, ModelStatusCard } from '../components/ModelStatusCard';
import { ClassificationMixCard } from '../components/ClassificationMixCard';
import { EmptyState, ErrorState, Spinner } from '../components/Feedback';
import { PageHeader } from '../components/PageHeader';
import { RecentConfidenceCard } from '../components/RecentConfidenceCard';
import { useModel } from '../context/ModelContext';
import { api, isAbortError } from '../lib/api';
import { cn, formatCount, formatPercent } from '../lib/utils';
import type { AnalysisListResponse } from '../types/api';

interface KpiCardProps {
  label: string;
  value: string | null;
  detail: string;
  icon: typeof Cpu;
  accentClass: string;
  loading: boolean;
}

function KpiCard({ label, value, detail, icon: Icon, accentClass, loading }: KpiCardProps) {
  return (
    <div className="card flex items-start gap-3.5 p-5">
      <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', accentClass)}>
        <Icon aria-hidden="true" className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{label}</p>
        {loading ? (
          <>
            <div className="skeleton mt-2 h-7 w-20" />
            <div className="skeleton mt-2 h-3 w-28" />
          </>
        ) : (
          <>
            <p className="mt-1 font-display text-2xl font-extrabold tracking-tight text-slate-950">
              {value ?? '—'}
            </p>
            <p className="mt-0.5 truncate text-xs text-slate-500">{detail}</p>
          </>
        )}
      </div>
    </div>
  );
}

function ChartSkeleton({ tall = false }: { tall?: boolean }) {
  return (
    <div className="card p-5 sm:p-6" aria-busy="true" aria-label="Loading chart">
      <div className="skeleton h-3 w-24" />
      <div className="skeleton mt-2 h-5 w-44" />
      <div className="skeleton mt-2 h-4 w-64 max-w-full" />
      <div className={cn('skeleton mt-5 w-full', tall ? 'h-[260px]' : 'h-[208px]')} />
    </div>
  );
}

function RecentListSkeleton() {
  return (
    <div className="card p-5 sm:p-6" aria-busy="true" aria-label="Loading recent analyses">
      <div className="skeleton h-3 w-24" />
      <div className="skeleton mt-2 h-5 w-44" />
      <div className="mt-5 space-y-3">
        {Array.from({ length: 3 }, (_, index) => (
          <div key={index} className="skeleton h-[104px] w-full rounded-xl" />
        ))}
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { model, loading: modelLoading, refresh: refreshModel } = useModel();
  const [history, setHistory] = useState<AnalysisListResponse | null>(null);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    setHistoryLoading(true);
    setHistoryError(null);

    api
      .listAnalyses({ limit: 8, offset: 0 }, controller.signal)
      .then((response) => {
        if (!active) {
          return;
        }
        setHistory(response);
      })
      .catch((caught: unknown) => {
        if (!active || isAbortError(caught)) {
          return;
        }
        setHistoryError(caught instanceof Error ? caught.message : 'Unable to load history.');
      })
      .finally(() => {
        if (active) {
          setHistoryLoading(false);
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [reloadKey]);

  const initialLoading = historyLoading && !history && !historyError;
  const total = history?.total ?? 0;
  const fakeCount = history?.label_counts.fake ?? 0;
  const realCount = history?.label_counts.real ?? 0;
  const recentItems = history?.items.slice(0, 3) ?? [];
  const busy = historyLoading || modelLoading;

  const modelValue = modelLoading && !model ? null : model?.available ? 'Ready' : 'Unavailable';
  const architectureLabel =
    model?.architecture === 'DistilBertForSequenceClassification'
      ? 'DistilBERT'
      : (model?.architecture ?? 'Local model');
  const modelDetail = model?.available
    ? `${architectureLabel} · ${model.device?.toUpperCase() ?? 'device unknown'}`
    : modelLoading
      ? 'Checking local model'
      : 'Check configuration and model files';
  const countsUnavailable = Boolean(historyError) || history === null;

  const refreshAll = () => {
    refreshModel();
    setReloadKey((value) => value + 1);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Research workspace"
        title="Overview"
        description="Monitor the local classifier, review aggregate classification counts, and inspect recent analyses stored on this machine."
        actions={
          <>
            <button type="button" onClick={refreshAll} disabled={busy} className="btn-secondary">
              <RefreshCw aria-hidden="true" className={cn('h-4 w-4', busy && 'animate-spin')} />
              Refresh
            </button>
            <Link to="/analyze" className="btn-primary">
              <Plus aria-hidden="true" className="h-4 w-4" />
              New analysis
            </Link>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Model status"
          value={countsUnavailable && !model ? (modelLoading ? null : 'Offline') : modelValue}
          detail={modelDetail}
          icon={Cpu}
          accentClass="bg-indigo-50 text-indigo-600"
          loading={initialLoading && modelLoading}
        />
        <KpiCard
          label="Total analyses"
          value={countsUnavailable ? null : formatCount(total)}
          detail="Stored in local history"
          icon={Database}
          accentClass="bg-slate-100 text-slate-600"
          loading={initialLoading}
        />
        <KpiCard
          label="Classified fake"
          value={countsUnavailable ? null : formatCount(fakeCount)}
          detail={
            countsUnavailable
              ? 'History unavailable'
              : total > 0
                ? `${formatPercent(fakeCount / total)} of stored analyses`
                : 'No stored analyses yet'
          }
          icon={AlertTriangle}
          accentClass="bg-rose-50 text-rose-600"
          loading={initialLoading}
        />
        <KpiCard
          label="Classified real"
          value={countsUnavailable ? null : formatCount(realCount)}
          detail={
            countsUnavailable
              ? 'History unavailable'
              : total > 0
                ? `${formatPercent(realCount / total)} of stored analyses`
                : 'No stored analyses yet'
          }
          icon={CircleDot}
          accentClass="bg-emerald-50 text-emerald-600"
          loading={initialLoading}
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-12">
        <ModelStatusCard className="xl:col-span-7" />
        <div className="min-w-0 xl:col-span-5">
          {historyError ? (
            <div className="card h-full p-5 sm:p-6">
              <p className="eyebrow">All stored analyses</p>
              <h2 className="mt-1 font-display text-lg font-bold text-slate-950">Classification mix</h2>
              <ErrorState
                compact
                className="mt-4"
                title="History is unavailable"
                message={historyError}
                onRetry={() => setReloadKey((value) => value + 1)}
              />
            </div>
          ) : initialLoading ? (
            <ChartSkeleton />
          ) : (
            <ClassificationMixCard
              className="h-full"
              fakeCount={fakeCount}
              realCount={realCount}
              total={total}
            />
          )}
        </div>
      </div>

      {historyError ? (
        <div className="card p-5 sm:p-6">
          <ErrorState
            title="Unable to load recent activity"
            message={historyError}
            onRetry={() => setReloadKey((value) => value + 1)}
          />
        </div>
      ) : (
        <div className="grid gap-6 xl:grid-cols-12">
          <div className="min-w-0 xl:col-span-7">
            {initialLoading ? (
              <ChartSkeleton tall />
            ) : (
              <RecentConfidenceCard className="h-full" items={history?.items ?? []} />
            )}
          </div>

          <div className="min-w-0 xl:col-span-5">
            {initialLoading ? (
              <RecentListSkeleton />
            ) : (
              <section className="card flex h-full flex-col p-5 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="eyebrow">History</p>
                    <h2 className="mt-1 font-display text-lg font-bold text-slate-950">
                      Recent analyses
                    </h2>
                  </div>
                  <Link
                    to="/history"
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-indigo-600 transition hover:bg-indigo-50 hover:text-indigo-800"
                  >
                    View all
                    <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
                  </Link>
                </div>
                <p className="mt-1 text-sm text-slate-500">
                  {total > 0
                    ? `Showing ${recentItems.length} of ${formatCount(total)} stored ${total === 1 ? 'analysis' : 'analyses'}.`
                    : 'Your latest stored analyses will appear here.'}
                </p>

                {recentItems.length === 0 ? (
                  <div className="mt-5 flex-1">
                    <EmptyState
                      icon={FileSearch}
                      title="No analyses yet"
                      description="Submit a headline and article to run real local inference and save the result to history."
                      compact
                      action={
                        <Link to="/analyze" className="btn-primary">
                          <Plus aria-hidden="true" className="h-4 w-4" />
                          Analyze an article
                        </Link>
                      }
                    />
                  </div>
                ) : (
                  <div className="mt-4 flex-1 space-y-3">
                    {recentItems.map((item) => (
                      <AnalysisListItem key={item.analysis_id} analysis={item} />
                    ))}
                    {historyLoading && (
                      <div className="flex items-center justify-center gap-2 py-2 text-xs text-slate-500">
                        <Spinner className="h-3.5 w-3.5" />
                        Updating history…
                      </div>
                    )}
                  </div>
                )}
              </section>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
