import type { PredictionLabel } from '../types/api';

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

const percentFormatter = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

const compactNumberFormatter = new Intl.NumberFormat('en-US', {
  notation: 'compact',
  maximumFractionDigits: 1,
});

const integerFormatter = new Intl.NumberFormat('en-US');

const dateTimeFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

export function formatPercent(probability: number, digits = 1): string {
  const safe = Number.isFinite(probability) ? Math.min(1, Math.max(0, probability)) : 0;
  if (digits === 1) {
    return `${percentFormatter.format(safe * 100)}%`;
  }
  return `${(safe * 100).toFixed(digits)}%`;
}

export function formatCount(value: number): string {
  return integerFormatter.format(value);
}

export function formatCompactNumber(value: number): string {
  return compactNumberFormatter.format(value);
}

export function formatDateTime(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return iso;
  }
  return dateTimeFormatter.format(parsed);
}

export function truncateText(text: string, maxLength: number): string {
  if (text.length <= maxLength) {
    return text;
  }
  return `${text.slice(0, Math.max(0, maxLength - 1)).trimEnd()}…`;
}

export function compactHeadline(text: string, maxLength = 30): string {
  const clean = text.trim().replace(/\s+/g, ' ');
  if (clean.length <= maxLength) {
    return clean;
  }
  const words = clean.split(' ');
  const headBudget = Math.max(4, Math.ceil(maxLength * 0.42));
  let head = '';
  for (const word of words) {
    const candidate = head ? `${head} ${word}` : word;
    if (candidate.length > headBudget) {
      break;
    }
    head = candidate;
  }
  if (!head) {
    return `${clean.slice(0, Math.max(1, headBudget - 1)).trimEnd()}…`;
  }
  const tailBudget = maxLength - head.length - 1;
  let tail = '';
  for (let index = words.length - 1; index >= 0; index -= 1) {
    const word = words[index];
    const candidate = tail ? `${word} ${tail}` : word;
    if (candidate.length > tailBudget) {
      break;
    }
    tail = candidate;
  }
  if (!tail) {
    return truncateText(clean, maxLength);
  }
  return `${head}…${tail}`;
}

export function labelDisplayName(label: PredictionLabel): string {
  return label === 'fake' ? 'Fake' : 'Real';
}

export function labelTone(label: PredictionLabel): 'rose' | 'emerald' {
  return label === 'fake' ? 'rose' : 'emerald';
}

export function labelHex(label: PredictionLabel): string {
  return label === 'fake' ? '#e11d48' : '#059669';
}

export function clampProbability(probability: number): number {
  if (!Number.isFinite(probability)) {
    return 0;
  }
  return Math.min(1, Math.max(0, probability));
}
