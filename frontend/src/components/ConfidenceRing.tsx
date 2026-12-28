import { clampProbability, cn, formatPercent } from '../lib/utils';

interface ConfidenceRingProps {
  confidence: number;
  size?: number;
  strokeWidth?: number;
  label?: string;
  tone?: 'indigo' | 'rose' | 'emerald';
  className?: string;
}

const toneClass = {
  indigo: 'text-indigo-600',
  rose: 'text-rose-500',
  emerald: 'text-emerald-500',
};

export function ConfidenceRing({
  confidence,
  size = 150,
  strokeWidth = 11,
  label = 'Confidence',
  tone = 'indigo',
  className,
}: ConfidenceRingProps) {
  const normalized = clampProbability(confidence);
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - normalized);

  return (
    <div
      role="img"
      aria-label={`${label}: ${formatPercent(normalized)}`}
      className={cn('relative inline-flex shrink-0 items-center justify-center', className)}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className="text-slate-100"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          className={cn('transition-[stroke-dashoffset] duration-700 ease-out', toneClass[tone])}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span
          className="font-display font-extrabold tracking-tight text-slate-950"
          style={{ fontSize: Math.max(20, size * 0.2) }}
        >
          {formatPercent(normalized)}
        </span>
        {label && (
          <span className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">
            {label}
          </span>
        )}
      </div>
    </div>
  );
}
