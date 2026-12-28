export type PredictionLabel = 'fake' | 'real';

export interface ErrorEnvelope {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export interface HealthResponse {
  status: 'ok' | 'degraded';
  service: string;
  version: string;
  model_available: boolean;
  timestamp: string;
}

export interface ModelTechnicalInfo {
  num_hidden_layers: number | null;
  hidden_size: number | null;
  num_attention_heads: number | null;
  vocab_size: number | null;
  dtype: string | null;
  load_time_seconds: number | null;
  dependencies: Record<string, string>;
}

export interface ModelStatusResponse {
  status: 'available' | 'unavailable';
  available: boolean;
  loaded: boolean;
  name: string;
  architecture: string | null;
  labels: Record<string, string>;
  max_sequence_length: number | null;
  device: string | null;
  parameter_count: number | null;
  detail: string;
  error: string | null;
  source: string;
  technical: ModelTechnicalInfo | null;
}

export interface ModelSummary {
  name: string;
  architecture: string;
  device: string;
  max_sequence_length: number;
  labels: Record<string, string>;
  source: string;
}

export interface AnalyzePayload {
  headline: string;
  article: string;
}

export interface AnalysisResponse {
  analysis_id: string;
  created_at: string;
  status: 'completed';
  headline: string;
  article: string;
  predicted_label: PredictionLabel;
  fake_probability: number;
  real_probability: number;
  confidence: number;
  model: ModelSummary;
  tokens_used: number;
  was_truncated: boolean;
  warnings: string[];
  limitations: string[];
}

export interface AnalysisSummary {
  analysis_id: string;
  created_at: string;
  status: 'completed';
  headline: string;
  predicted_label: PredictionLabel;
  confidence: number;
  fake_probability: number;
  real_probability: number;
  model_name: string;
  was_truncated: boolean;
}

export interface AnalysisListResponse {
  items: AnalysisSummary[];
  total: number;
  limit: number;
  offset: number;
  label_counts: Record<string, number>;
}

export interface AnalysisListParams {
  limit?: number;
  offset?: number;
  q?: string;
  label?: PredictionLabel;
}
