import { useEffect, useState } from 'react';
import { isAxiosError } from 'axios';

export function errorMessage(error: unknown, fallback = 'Không tải được dữ liệu.') {
  const response = isAxiosError(error) ? error.response?.data : undefined;
  const message = Array.isArray(response?.error) ? response.error : response?.message;
  if (Array.isArray(message)) return message.join(' · ');
  return typeof message === 'string' ? message : fallback;
}

export function useAdminResource<T>(load: (signal: AbortSignal) => Promise<T>, delay = 0) {
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState<{
    load: typeof load; version: number; data?: T; error?: string;
  }>();
  const current = result?.load === load && result.version === version ? result : undefined;

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      load(controller.signal)
        .then((data) => { if (!controller.signal.aborted) setResult({ load, version, data }); })
        .catch((error) => { if (!controller.signal.aborted) setResult({ load, version, error: errorMessage(error) }); });
    }, delay);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [load, delay, version]);

  return { data: current?.data, error: current?.error, loading: !current, reload: () => setVersion((value) => value + 1) };
}
