import {
  ChevronLeft,
  ChevronRight,
  Filter,
  History as HistoryIcon,
  Plus,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnalysisListItem } from '../components/ModelStatusCard';
import { EmptyState, ErrorState, Spinner } from '../components/Feedback';
import { PageHeader } from '../components/PageHeader';
import { api, isAbortError } from '../lib/api';
import { cn, formatCount, truncateText } from '../lib/utils';
import type { AnalysisListResponse, PredictionLabel } from '../types/api';

const PAGE_SIZE = 8;

type LabelFilter = 'all' | PredictionLabel;

const FILTER_OPTIONS: Array<{ value: LabelFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'fake', label: 'Fake' },
  { value: 'real', label: 'Real' },
];

function ListSkeleton() {
  return (
    <div className="grid gap-3 md:grid-cols-2" aria-busy="true" aria-label="Loading analyses">
      {Array.from({ length: 6 }, (_, index) => (
        <div key={index} className="rounded-xl border border-slate-200/80 bg-white p-4">
          <div className="skeleton h-5 w-16 rounded-full" />
          <div className="skeleton mt-3 h-4 w-11/12" />
          <div className="skeleton mt-2 h-4 w-2/3" />
          <div className="skeleton mt-4 h-3 w-40" />
          <div className="skeleton mt-3 h-1.5 w-full rounded-full" />
        </div>
      ))}
    </div>
  );
}

export default function HistoryPage() {
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [labelFilter, setLabelFilter] = useState<LabelFilter>('all');
  const [offset, setOffset] = useState(0);
  const [data, setData] = useState<AnalysisListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    setLoading(true);
    setError(null);

    api
      .listAnalyses(
        {
          limit: PAGE_SIZE,
          offset,
          q: debouncedQuery || undefined,
          label: labelFilter === 'all' ? undefined : labelFilter,
        },
        controller.signal,
      )
      .then((response) => {
        if (!active) {
          return;
        }
        setData(response);
      })
      .catch((caught: unknown) => {
        if (!active || isAbortError(caught)) {
          return;
        }
        setData(null);
        setError(caught instanceof Error ? caught.message : 'Unable to load analysis history.');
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
  }, [offset, labelFilter, debouncedQuery, reloadKey]);

  const handleSearchChange = (value: string) => {
    setSearchInput(value);
    setOffset(0);
    if (!value.trim()) {
      setDebouncedQuery('');
    }
  };

  const handleClearSearch = () => {
    setSearchInput('');
    setDebouncedQuery('');
    setOffset(0);
  };

  const handleFilterChange = (next: LabelFilter) => {
    setLabelFilter(next);
    setOffset(0);
  };

  const handleClearFilters = () => {
    setSearchInput('');
    setDebouncedQuery('');
    setLabelFilter('all');
    setOffset(0);
  };

  const initialLoading = loading && data === null && !error;
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const currentPage = Math.floor(offset / PAGE_SIZE) + 1;
  const hasFilters = debouncedQuery.length > 0 || labelFilter !== 'all';
  const startIndex = total === 0 ? 0 : offset + 1;
  const endIndex = Math.min(offset + PAGE_SIZE, total);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Analysis archive"
        title="History"
        description="Search, filter, and revisit every analysis stored in the local JSON history. All records come directly from the backend."
        actions={
          <>
            <button
              type="button"
              onClick={() => setReloadKey((value) => value + 1)}
              disabled={loading}
              className="btn-secondary"
            >
              <RefreshCw aria-hidden="true" className={cn('h-4 w-4', loading && 'animate-spin')} />
              Refresh
            </button>
            <Link to="/analyze" className="btn-primary">
              <Plus aria-hidden="true" className="h-4 w-4" />
              New analysis
            </Link>
          </>
        }
      />

      <section className="card p-4 sm:p-5">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative sm:w-80">
              <label htmlFor="history-search" className="sr-only">
                Search analyses
              </label>
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              />
              <input
                id="history-search"
                type="search"
                value={searchInput}
                onChange={(event) => handleSearchChange(event.target.value)}
                maxLength={200}
                placeholder="Search headline, article, or ID…"
                className="text-input py-2.5 pl-10 pr-10"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={handleClearSearch}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                >
                  <X aria-hidden="true" className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Filter aria-hidden="true" className="hidden h-4 w-4 shrink-0 text-slate-400 sm:block" />
              <div
                role="group"
                aria-label="Filter by predicted label"
                className="inline-flex rounded-xl bg-slate-100 p-1"
              >
                {FILTER_OPTIONS.map((option) => {
                  const active = labelFilter === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleFilterChange(option.value)}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition',
                        active
                          ? option.value === 'fake'
                            ? 'bg-white text-rose-700 shadow-soft ring-1 ring-inset ring-rose-200'
                            : option.value === 'real'
                              ? 'bg-white text-emerald-700 shadow-soft ring-1 ring-inset ring-emerald-200'
                              : 'bg-white text-slate-900 shadow-soft ring-1 ring-inset ring-slate-200'
                          : 'text-slate-500 hover:text-slate-800',
                      )}
                    >
                      {option.value !== 'all' && (
                        <span
                          aria-hidden="true"
                          className={cn(
                            'h-1.5 w-1.5 rounded-full',
                            option.value === 'fake' ? 'bg-rose-500' : 'bg-emerald-500',
                          )}
                        />
                      )}
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {hasFilters && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="btn-ghost self-start px-3 py-2 text-xs xl:self-auto"
            >
              <X aria-hidden="true" className="h-3.5 w-3.5" />
              Clear filters
            </button>
          )}
        </div>

        <div className="mt-4 flex flex-col gap-2 border-t border-slate-100 pt-3 text-sm text-slate-600 sm:flex-row sm:items-center sm:justify-between">
          <p aria-live="polite">
            {initialLoading ? (
              <span className="inline-flex items-center gap-2 text-slate-500">
                <Spinner className="h-3.5 w-3.5" />
                Loading analyses…
              </span>
            ) : data ? (
              <>
                <span className="font-semibold text-slate-900">{formatCount(total)}</span>{' '}
                {total === 1 ? 'analysis' : 'analyses'}
                {debouncedQuery && (
                  <>
                    {' '}
                    matching{' '}
                    <span className="font-semibold text-slate-900">
                      “{truncateText(debouncedQuery, 42)}”
                    </span>
                  </>
                )}
                {labelFilter !== 'all' && (
                  <>
                    {' '}
                    classified as{' '}
                    <span
                      className={cn(
                        'font-semibold capitalize',
                        labelFilter === 'fake' ? 'text-rose-700' : 'text-emerald-700',
                      )}
                    >
                      {labelFilter}
                    </span>
                  </>
                )}
                {loading && (
                  <span className="ml-2 inline-flex items-center gap-1.5 text-xs text-slate-400">
                    <Spinner className="h-3 w-3" />
                    Updating
                  </span>
                )}
              </>
            ) : (
              'History unavailable'
            )}
          </p>
          {data && total > 0 && (
            <p className="shrink-0 text-xs tabular-nums text-slate-500">
              Showing {formatCount(startIndex)}–{formatCount(endIndex)} of {formatCount(total)}
            </p>
          )}
        </div>
      </section>

      {initialLoading ? (
        <ListSkeleton />
      ) : error ? (
        <div className="card p-5 sm:p-6">
          <ErrorState
            title="Unable to load history"
            message={error}
            onRetry={() => setReloadKey((value) => value + 1)}
          />
        </div>
      ) : data && data.items.length === 0 ? (
        hasFilters ? (
          <div className="card p-5 sm:p-6">
            <EmptyState
              icon={Search}
              title="No matching analyses"
              description="No stored analyses match the current search and label filter. Try a different term or clear the filters."
              action={
                <button type="button" onClick={handleClearFilters} className="btn-secondary">
                  <X aria-hidden="true" className="h-4 w-4" />
                  Clear filters
                </button>
              }
            />
          </div>
        ) : (
          <div className="card p-5 sm:p-6">
            <EmptyState
              icon={HistoryIcon}
              title="No analyses yet"
              description="Submit a headline and article to run real local inference and save the result to your history."
              action={
                <Link to="/analyze" className="btn-primary">
                  <Plus aria-hidden="true" className="h-4 w-4" />
                  Start an analysis
                </Link>
              }
            />
          </div>
        )
      ) : data ? (
        <>
          <div
            className={cn(
              'grid gap-3 transition-opacity md:grid-cols-2',
              loading && 'opacity-60',
            )}
            aria-busy={loading}
          >
            {data.items.map((item) => (
              <AnalysisListItem key={item.analysis_id} analysis={item} />
            ))}
          </div>

          {total > PAGE_SIZE && (
            <nav
              aria-label="History pagination"
              className="flex flex-col items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3 shadow-soft sm:flex-row"
            >
              <p className="text-xs text-slate-500">
                Page {formatCount(currentPage)} of {formatCount(totalPages)}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
                  disabled={offset === 0 || loading}
                  className="btn-secondary px-3 py-1.5 text-xs"
                >
                  <ChevronLeft aria-hidden="true" className="h-4 w-4" />
                  Previous
                </button>
                <span className="min-w-[92px] text-center text-xs font-semibold tabular-nums text-slate-700">
                  {formatCount(startIndex)}–{formatCount(endIndex)} of {formatCount(total)}
                </span>
                <button
                  type="button"
                  onClick={() => setOffset(offset + PAGE_SIZE)}
                  disabled={offset + PAGE_SIZE >= total || loading}
                  className="btn-secondary px-3 py-1.5 text-xs"
                >
                  Next
                  <ChevronRight aria-hidden="true" className="h-4 w-4" />
                </button>
              </div>
            </nav>
          )}
        </>
      ) : null}
    </div>
  );
}
