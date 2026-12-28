import { PieChart as PieChartIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { cn, formatCount, formatPercent } from '../lib/utils';
import { EmptyState } from './Feedback';

interface ClassificationMixCardProps {
  fakeCount: number;
  realCount: number;
  total: number;
  className?: string;
}

export function ClassificationMixCard({
  fakeCount,
  realCount,
  total,
  className,
}: ClassificationMixCardProps) {
  const entries = [
    {
      key: 'fake',
      name: 'Fake',
      value: fakeCount,
      color: '#e11d48',
      dotClass: 'bg-rose-500',
      textClass: 'text-rose-700',
    },
    {
      key: 'real',
      name: 'Real',
      value: realCount,
      color: '#059669',
      dotClass: 'bg-emerald-500',
      textClass: 'text-emerald-700',
    },
  ];
  const chartData = entries.filter((entry) => entry.value > 0);

  return (
    <section className={cn('card flex flex-col p-5 sm:p-6', className)}>
      <div>
        <p className="eyebrow">All stored analyses</p>
        <h2 className="mt-1 font-display text-lg font-bold text-slate-950">Classification mix</h2>
        <p className="mt-1 text-sm text-slate-500">Predicted label distribution across history.</p>
      </div>

      {total === 0 ? (
        <div className="mt-5 flex-1">
          <EmptyState
            icon={PieChartIcon}
            title="No classifications yet"
            description="Run your first analysis to see the stored label distribution here."
            compact
            action={
              <Link to="/analyze" className="btn-primary">
                Start an analysis
              </Link>
            }
          />
        </div>
      ) : (
        <div className="mt-3 flex flex-1 flex-col items-center gap-4 sm:flex-row lg:flex-col xl:flex-row">
          <div
            role="img"
            aria-label={`Classification mix: ${formatCount(fakeCount)} fake and ${formatCount(realCount)} real out of ${formatCount(total)} stored analyses.`}
            className="relative h-[208px] w-full max-w-[220px] shrink-0"
          >
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={chartData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={86}
                  paddingAngle={chartData.length > 1 ? 3 : 0}
                  stroke="none"
                  isAnimationActive={false}
                >
                  {chartData.map((entry) => (
                    <Cell key={entry.key} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  cursor={false}
                  contentStyle={{
                    borderRadius: 12,
                    borderColor: '#e2e8f0',
                    boxShadow: '0 12px 28px -16px rgba(15, 23, 42, 0.25)',
                    fontSize: 12,
                  }}
                  formatter={(value, name) => [
                    `${formatCount(Number(value))} ${Number(value) === 1 ? 'analysis' : 'analyses'}`,
                    String(name),
                  ]}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-display text-3xl font-extrabold tracking-tight text-slate-950">
                {formatCount(total)}
              </span>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {total === 1 ? 'Analysis' : 'Analyses'}
              </span>
            </div>
          </div>

          <div className="w-full min-w-0 flex-1 space-y-2.5">
            {entries.map((entry) => (
              <div
                key={entry.key}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/70 bg-slate-50/70 px-3.5 py-2.5"
              >
                <span className="flex items-center gap-2 text-sm font-semibold text-slate-700">
                  <span aria-hidden="true" className={cn('h-2 w-2 rounded-full', entry.dotClass)} />
                  {entry.name}
                </span>
                <span className="text-right">
                  <span className={cn('font-display text-sm font-bold tabular-nums', entry.textClass)}>
                    {formatCount(entry.value)}
                  </span>
                  <span className="ml-2 text-xs tabular-nums text-slate-500">
                    {formatPercent(total > 0 ? entry.value / total : 0)}
                  </span>
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
