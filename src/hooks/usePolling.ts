import { useCallback, useEffect, useRef, useState } from 'react';

export interface UsePollingResult<T> {
  data: T | null;
  setData: React.Dispatch<React.SetStateAction<T | null>>;
  loading: boolean;
  error: string | null;
  reload: () => void;
}

export function usePolling<T>(
  fetcher: (signal: AbortSignal) => Promise<T>,
  intervalMs: number | null
): UsePollingResult<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const hasDataRef = useRef(false);

  const reload = useCallback(() => {
    if (!hasDataRef.current) {
      setLoading(true);
    }
    setError(null);
    setReloadKey((k) => k + 1);
  }, []);

  useEffect(() => {
    let alive = true;
    const controller = new AbortController();

    fetcher(controller.signal)
      .then((result) => {
        if (!alive || controller.signal.aborted) return;
        hasDataRef.current = true;
        setData(result);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!alive || controller.signal.aborted) return;
        if (!hasDataRef.current) {
          setError(err instanceof Error ? err.message : 'Ошибка загрузки');
        }
      })
      .finally(() => {
        if (!alive || controller.signal.aborted) return;
        setLoading(false);
      });

    return () => {
      alive = false;
      controller.abort();
    };
  }, [fetcher, reloadKey]);

  useEffect(() => {
    if (intervalMs === null || intervalMs <= 0) {
      return;
    }

    let alive = true;
    let inFlight = false;
    let pollController: AbortController | null = null;

    const runPoll = async () => {
      if (!alive || inFlight || document.visibilityState !== 'visible') {
        return;
      }

      inFlight = true;
      const controller = new AbortController();
      pollController = controller;

      try {
        const result = await fetcher(controller.signal);
        if (!alive || controller.signal.aborted) return;
        setData(result);
        setError(null);
      } catch {
        // При фоновом опросе не заменяем уже загруженные данные ошибкой
      } finally {
        if (pollController === controller) {
          pollController = null;
        }
        inFlight = false;
      }
    };

    const timerId = window.setInterval(() => {
      void runPoll();
    }, intervalMs);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void runPoll();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      alive = false;
      window.clearInterval(timerId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      pollController?.abort();
    };
  }, [fetcher, intervalMs]);

  return { data, setData, loading, error, reload };
}
