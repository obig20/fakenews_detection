import { clampProbability, cn, formatPercent, labelTone } from '../lib/utils';
import type { PredictionLabel } from '../types/api';

interface ProbabilityBarsProps {
  fakeProbability: number;
  realProbability: number;
}

interface ProbabilityRowProps {
  name: string;
  label: PredictionLabel;
  probability: number;
}

function ProbabilityRow({ name, label, probability }: ProbabilityRowProps) {
  const normalized = clampProbability(probability);
  const percentage = normalized * 100;
  const tone = labelTone(label);

  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        <span className="text-sm font-semibold text-slate-700">{name}</span>
        <span
          className={cn(
            'font-display text-sm font-bold tabular-nums',
            tone === 'rose' ? 'text-rose-700' : 'text-emerald-700',
          )}
        >
          {formatPercent(normalized)}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={`${name} probability`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(percentage)}
        className="h-2.5 overflow-hidden rounded-full bg-slate-100"
      >
        <div
          className={cn(
            'h-full rounded-full transition-[width] duration-700 ease-out',
            tone === 'rose'
              ? 'bg-gradient-to-r from-rose-400 to-rose-600'
              : 'bg-gradient-to-r from-emerald-400 to-emerald-600',
          )}
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
}

export function ProbabilityBars({ fakeProbability, realProbability }: ProbabilityBarsProps) {
  return (
    <div className="space-y-4">
      <ProbabilityRow name="Fake probability" label="fake" probability={fakeProbability} />
      <ProbabilityRow name="Real probability" label="real" probability={realProbability} />
    </div>
  );
}
