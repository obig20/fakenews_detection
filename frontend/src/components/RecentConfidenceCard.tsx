import { BarChart3 } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { cn, compactHeadline, labelDisplayName, labelHex } from '../lib/utils';
import type { AnalysisSummary, PredictionLabel } from '../types/api';
import { EmptyState } from './Feedback';

interface ChartPoint {
  id: string;
  name: string;
  fullHeadline: string;
  confidencePct: number;
  label: PredictionLabel;
  color: string;
}

interface ConfidenceTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: ChartPoint }>;
}

function ConfidenceTooltip({ active, payload }: ConfidenceTooltipProps) {
  const point = payload?.[0]?.payload;
  if (!active || !point) {
    return null;
  }
  return (
    <div className="max-w-xs rounded-xl border border-slate-200 bg-white p-3 shadow-card">
      <p className="line-clamp-2 text-xs font-semibold leading-relaxed text-slate-800">
        {point.fullHeadline}
      </p>
      <p className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-600">
        <span
          aria-hidden="true"
          className="h-2 w-2 shrink-0 rounded-full"
          style={{ backgroundColor: point.color }}
        />
        {labelDisplayName(point.label)} · {point.confidencePct.toFixed(1)}% confidence
      </p>
    </div>
  );
}

function ConfidenceChart({ data }: { data: ChartPoint[] }) {
  const height = Math.max(224, data.length * 46 + 28);

  return (
    <div className="w-full min-w-0" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          layout="vertical"
          margin={{ top: 4, right: 22, bottom: 4, left: 4 }}
          barCategoryGap={10}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
          <XAxis
            type="number"
            domain={[0, 100]}
            ticks={[0, 25, 50, 75, 100]}
            tickFormatter={(value: number) => `${value}%`}
            tick={{ fill: '#64748b', fontSize: 11 }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            type="category"
            dataKey="name"
            width={126}
            tickMargin={6}
            tick={{ fill: '#475569', fontSize: 10.5 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            content={<ConfidenceTooltip />}
            cursor={{ fill: 'rgba(248, 250, 252, 0.9)' }}
          />
          <Bar
            dataKey="confidencePct"
            radius={[0, 6, 6, 0]}
            barSize={16}
            isAnimationActive={false}
          >
            {data.map((entry) => (
              <Cell key={entry.id} fill={entry.color} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

interface RecentConfidenceCardProps {
  items: AnalysisSummary[];
  className?: string;
}

export function RecentConfidenceCard({ items, className }: RecentConfidenceCardProps) {
  const data: ChartPoint[] = items
    .slice(0, 8)
    .map((item) => ({
      id: item.analysis_id,
      name: compactHeadline(item.headline, 30),
      fullHeadline: item.headline,
      confidencePct: Math.round(Math.min(1, Math.max(0, item.confidence)) * 1000) / 10,
      label: item.predicted_label,
      color: labelHex(item.predicted_label),
    }))
    .reverse();

  return (
    <section className={cn('card flex flex-col p-5 sm:p-6', className)}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="eyebrow">Recent activity</p>
          <h2 className="mt-1 font-display text-lg font-bold text-slate-950">Confidence by analysis</h2>
        </div>
        <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-2 w-2 rounded-full bg-rose-500" />
            Fake
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-2 w-2 rounded-full bg-emerald-500" />
            Real
          </span>
        </div>
      </div>
      <p className="mt-1 text-sm text-slate-500">
        {data.length > 0
          ? `Model confidence for the ${data.length} most recent stored ${data.length === 1 ? 'analysis' : 'analyses'}.`
          : 'Stored analyses will appear here after you run one.'}
      </p>

      {data.length === 0 ? (
        <div className="mt-5 flex-1">
          <EmptyState
            icon={BarChart3}
            title="No confidence data yet"
            description="Analyze a headline and article to populate this chart with real model scores."
            compact
            action={
              <Link to="/analyze" className="btn-primary">
                Analyze an article
              </Link>
            }
          />
        </div>
      ) : (
        <div
          className="mt-4"
          role="img"
          aria-label="Bar chart of model confidence for recent analyses. Bar color indicates whether the model label was fake or real."
        >
          <ConfidenceChart data={data} />
        </div>
      )}
    </section>
  );
}
