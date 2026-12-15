import { failure, type Result } from '../domain/contracts';

export const cancelled = () => failure('request-cancelled', 'This request was cancelled.');

/** A caller may stop waiting without cancelling work shared with other callers. */
export async function waitForRequest<T>(signal: AbortSignal | undefined, run: () => Promise<Result<T>>, abortResult = cancelled): Promise<Result<T>> {
  if (!signal) return run();
  if (signal.aborted) return abortResult();

  let onAbort: () => void = () => {};
  const interrupted = new Promise<Result<never>>(resolve => {
    onAbort = () => resolve(abortResult());
    signal.addEventListener('abort', onAbort, { once: true });
  });
  try {
    return await Promise.race([interrupted, run()]);
  } finally {
    signal.removeEventListener('abort', onAbort);
  }
}
