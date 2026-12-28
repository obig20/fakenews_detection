import type { LucideIcon } from 'lucide-react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, LoaderCircle, RefreshCw } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '../lib/utils';

export function Spinner({ className }: { className?: string }) {
  return <LoaderCircle aria-hidden="true" className={cn('h-5 w-5 animate-spin', className)} />;
}

type AlertVariant = 'error' | 'warning' | 'info' | 'success';

const alertStyles: Record<
  AlertVariant,
  { container: string; icon: string; title: string; body: string; Icon: LucideIcon }
> = {
  error: {
    container: 'border-rose-200 bg-rose-50/90',
    icon: 'text-rose-600',
    title: 'text-rose-950',
    body: 'text-rose-800',
    Icon: AlertCircle,
  },
  warning: {
    container: 'border-amber-200 bg-amber-50/90',
    icon: 'text-amber-600',
    title: 'text-amber-950',
    body: 'text-amber-800',
    Icon: AlertTriangle,
  },
  info: {
    container: 'border-indigo-200 bg-indigo-50/80',
    icon: 'text-indigo-600',
    title: 'text-indigo-950',
    body: 'text-indigo-800',
    Icon: Info,
  },
  success: {
    container: 'border-emerald-200 bg-emerald-50/90',
    icon: 'text-emerald-600',
    title: 'text-emerald-950',
    body: 'text-emerald-800',
    Icon: CheckCircle2,
  },
};

interface AlertBannerProps {
  variant?: AlertVariant;
  title?: string;
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function AlertBanner({
  variant = 'error',
  title,
  children,
  action,
  className,
}: AlertBannerProps) {
  const styles = alertStyles[variant];
  const Icon = styles.Icon;

  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      className={cn('flex items-start gap-3 rounded-xl border p-4', styles.container, className)}
    >
      <Icon aria-hidden="true" className={cn('mt-0.5 h-5 w-5 shrink-0', styles.icon)} />
      <div className="min-w-0 flex-1">
        {title && <p className={cn('text-sm font-semibold', styles.title)}>{title}</p>}
        <div className={cn('text-sm leading-relaxed', styles.body, title && 'mt-0.5')}>
          {children}
        </div>
        {action && <div className="mt-3">{action}</div>}
      </div>
    </div>
  );
}

interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
  action?: ReactNode;
  compact?: boolean;
  className?: string;
}

export function ErrorState({
  title = 'Something went wrong',
  message,
  onRetry,
  retryLabel = 'Try again',
  action,
  compact = false,
  className,
}: ErrorStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-2xl border border-dashed border-rose-200 bg-rose-50/50 px-6 text-center',
        compact ? 'py-8' : 'py-12',
        className,
      )}
    >
      <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-rose-100 text-rose-600">
        <AlertCircle aria-hidden="true" className="h-5 w-5" />
      </span>
      <h3 className="mt-3 font-display text-base font-bold text-slate-900">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-slate-600">{message}</p>
      <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
        {onRetry && (
          <button type="button" onClick={onRetry} className="btn-secondary">
            <RefreshCw aria-hidden="true" className="h-4 w-4" />
            {retryLabel}
          </button>
        )}
        {action}
      </div>
    </div>
  );
}

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
  compact?: boolean;
  className?: string;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  compact = false,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 px-6 text-center',
        compact ? 'py-8' : 'py-12',
        className,
      )}
    >
      <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-indigo-600 shadow-soft ring-1 ring-slate-200">
        <Icon aria-hidden="true" className="h-5 w-5" />
      </span>
      <h3 className="mt-3 font-display text-base font-bold text-slate-900">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-slate-600">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
