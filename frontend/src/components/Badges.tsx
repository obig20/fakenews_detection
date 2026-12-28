import type { PredictionLabel } from '../types/api';
import { cn, labelDisplayName } from '../lib/utils';

interface PredictionBadgeProps {
  label: PredictionLabel;
  size?: 'sm' | 'md' | 'lg';
  prefix?: string;
  className?: string;
}

const sizeClasses = {
  sm: 'px-2 py-0.5 text-[11px] gap-1.5',
  md: 'px-2.5 py-1 text-xs gap-1.5',
  lg: 'px-3.5 py-1.5 text-sm gap-2',
};

const dotSizeClasses = {
  sm: 'h-1.5 w-1.5',
  md: 'h-1.5 w-1.5',
  lg: 'h-2 w-2',
};

export function PredictionBadge({
  label,
  size = 'md',
  prefix,
  className,
}: PredictionBadgeProps) {
  const isFake = label === 'fake';
  const name = labelDisplayName(label);

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full font-bold uppercase tracking-wide ring-1 ring-inset',
        isFake
          ? 'bg-rose-50 text-rose-700 ring-rose-200'
          : 'bg-emerald-50 text-emerald-700 ring-emerald-200',
        sizeClasses[size],
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn('rounded-full', dotSizeClasses[size], isFake ? 'bg-rose-500' : 'bg-emerald-500')}
      />
      {prefix ? (
        <span className="font-semibold tracking-normal normal-case opacity-80">
          {prefix} <span className="font-bold tracking-wide uppercase opacity-100">{name}</span>
        </span>
      ) : (
        name
      )}
    </span>
  );
}
