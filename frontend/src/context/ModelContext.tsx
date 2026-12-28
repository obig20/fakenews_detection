import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { api, isAbortError } from '../lib/api';
import type { HealthResponse, ModelStatusResponse } from '../types/api';

interface ModelContextValue {
  health: HealthResponse | null;
  model: ModelStatusResponse | null;
  loading: boolean;
  error: string | null;
  refresh: () => void;
}

const ModelContext = createContext<ModelContextValue | null>(null);

export function ModelProvider({ children }: { children: ReactNode }) {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [model, setModel] = useState<ModelStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    setLoading(true);
    setError(null);

    Promise.all([api.getHealth(controller.signal), api.getModel(controller.signal)])
      .then(([healthResponse, modelResponse]) => {
        if (!active) {
          return;
        }
        setHealth(healthResponse);
        setModel(modelResponse);
      })
      .catch((caught: unknown) => {
        if (!active || isAbortError(caught)) {
          return;
        }
        setHealth(null);
        setModel(null);
        setError(caught instanceof Error ? caught.message : 'Unable to load model status.');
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
  }, [refreshKey]);

  const refresh = useCallback(() => {
    setRefreshKey((value) => value + 1);
  }, []);

  const value = useMemo<ModelContextValue>(
    () => ({ health, model, loading, error, refresh }),
    [health, model, loading, error, refresh],
  );

  return <ModelContext.Provider value={value}>{children}</ModelContext.Provider>;
}

export function useModel(): ModelContextValue {
  const context = useContext(ModelContext);
  if (!context) {
    throw new Error('useModel must be used inside ModelProvider.');
  }
  return context;
}
