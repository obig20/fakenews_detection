import type {
  AnalysisListParams,
  AnalysisListResponse,
  AnalysisResponse,
  AnalyzePayload,
  ErrorEnvelope,
  HealthResponse,
  ModelStatusResponse,
} from '../types/api';

const configuredBase = import.meta.env.VITE_API_BASE_URL?.trim();
const normalizedBase = (configuredBase || 'http://127.0.0.1:8000/api/v1').replace(/\/+$/, '');

export const API_BASE_URL = normalizedBase;
export const API_DOCS_URL = `${normalizedBase.replace(/\/api\/v1$/, '')}/docs`;

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: unknown;

  constructor(message: string, status: number, code: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export interface FieldIssue {
  field: string;
  message: string;
}

export function isAbortError(error: unknown): boolean {
  return (
    (error instanceof DOMException && error.name === 'AbortError') ||
    (error instanceof Error && error.name === 'AbortError')
  );
}

export function extractFieldIssues(details: unknown): FieldIssue[] {
  if (!details || typeof details !== 'object') {
    return [];
  }
  const errors = (details as { errors?: unknown }).errors;
  if (!Array.isArray(errors)) {
    return [];
  }
  return errors.flatMap((item) => {
    if (!item || typeof item !== 'object') {
      return [];
    }
    const entry = item as { field?: unknown; message?: unknown };
    if (typeof entry.field !== 'string' || typeof entry.message !== 'string') {
      return [];
    }
    return [{ field: entry.field, message: entry.message }];
  });
}

function isErrorEnvelope(value: unknown): value is ErrorEnvelope {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const error = (value as { error?: unknown }).error;
  return Boolean(
    error &&
      typeof error === 'object' &&
      typeof (error as { code?: unknown }).code === 'string' &&
      typeof (error as { message?: unknown }).message === 'string',
  );
}

async function request<T>(
  path: string,
  options: { method?: string; body?: unknown; signal?: AbortSignal } = {},
): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal,
    });
  } catch (error) {
    if (isAbortError(error)) {
      throw error;
    }
    throw new ApiError(
      'Unable to reach the FakeGuard API. Confirm the backend is running and the API URL is correct.',
      0,
      'network_error',
    );
  }

  const rawText = await response.text();
  let parsed: unknown = null;
  if (rawText) {
    try {
      parsed = JSON.parse(rawText) as unknown;
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    if (isErrorEnvelope(parsed)) {
      throw new ApiError(
        parsed.error.message,
        response.status,
        parsed.error.code,
        parsed.error.details,
      );
    }
    throw new ApiError(
      `The API returned an unexpected error (HTTP ${response.status}).`,
      response.status,
      'http_error',
    );
  }

  if (parsed === null) {
    throw new ApiError('The API returned an empty or invalid JSON response.', response.status, 'invalid_response');
  }

  return parsed as T;
}

export const api = {
  getHealth(signal?: AbortSignal): Promise<HealthResponse> {
    return request<HealthResponse>('/health', { signal });
  },

  getModel(signal?: AbortSignal): Promise<ModelStatusResponse> {
    return request<ModelStatusResponse>('/model', { signal });
  },

  analyze(payload: AnalyzePayload, signal?: AbortSignal): Promise<AnalysisResponse> {
    return request<AnalysisResponse>('/analyze', {
      method: 'POST',
      body: payload,
      signal,
    });
  },

  listAnalyses(params: AnalysisListParams = {}, signal?: AbortSignal): Promise<AnalysisListResponse> {
    const search = new URLSearchParams();
    if (params.limit !== undefined) {
      search.set('limit', String(params.limit));
    }
    if (params.offset !== undefined) {
      search.set('offset', String(params.offset));
    }
    if (params.q) {
      search.set('q', params.q);
    }
    if (params.label) {
      search.set('label', params.label);
    }
    const query = search.toString();
    return request<AnalysisListResponse>(`/analyses${query ? `?${query}` : ''}`, { signal });
  },

  getAnalysis(analysisId: string, signal?: AbortSignal): Promise<AnalysisResponse> {
    return request<AnalysisResponse>(`/analyses/${encodeURIComponent(analysisId)}`, { signal });
  },
};
