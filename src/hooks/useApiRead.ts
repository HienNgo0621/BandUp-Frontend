import { useEffect, useState } from 'react';
import { failure, type Result } from '../services/domain/contracts';

export function useApiRead<T>(load: (signal: AbortSignal) => Promise<Result<T>>, enabled = true) {
  const [retry, setRetry] = useState(0);
  const [settled, setSettled] = useState<{ load: typeof load; retry: number; result: Result<T> }>();
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    async function run() {
      let result: Result<T>;
      try { result = await load(controller.signal); }
      catch { result = failure('not-ready', 'The information could not be loaded. Please try again.', true); }
      if (!controller.signal.aborted) setSettled({ load, retry, result });
    }
    void run();
    return () => controller.abort();
  }, [load, retry, enabled]);
  return {
    result: enabled && settled?.load === load && settled.retry === retry ? settled.result : undefined,
    retry: () => setRetry(value => value + 1),
  };
}
