import { failure, type Result } from '../domain/contracts';
import { createHttpTransport, type HttpRequest, type HttpTransport, type HttpTransportOptions } from './httpTransport';
import { createHttpUrlResolver } from './httpUrl';
import { cancelled, waitForRequest } from './requestAbort';

const authPaths = new Set(['/auth/login', '/auth/register', '/auth/refresh', '/auth/logout']);

function isUnauthenticated(result: Result<unknown>) {
  return !result.ok && result.error.status === 401 && result.error.backend?.code === 'UNAUTHENTICATED';
}

function decodeRefresh(payload: unknown): Result<void> {
  return payload && typeof payload === 'object' && 'message' in payload && typeof payload.message === 'string'
    ? { ok: true, value: undefined }
    : failure('invalid-response', 'Invalid refresh response.');
}

export interface ApiTransportOptions extends Pick<HttpTransportOptions, 'baseUrl' | 'fetch' | 'timeoutMs'> {
  onSessionExpired?: () => void;
}

export function createApiTransport(options: ApiTransportOptions): Result<HttpTransport> {
  if (!options.baseUrl.startsWith('/')) return failure('validation', 'The API requires a same-origin base path.');
  const resolveUrl = createHttpUrlResolver(options.baseUrl);
  if (!resolveUrl.ok) return resolveUrl;
  const transport = createHttpTransport({
    baseUrl: options.baseUrl,
    fetch: options.fetch,
    credentials: 'include',
    readBackendErrors: true,
    // Allow the first request to complete during a Render cold start.
    timeoutMs: options.timeoutMs ?? 70_000,
  });
  if (!transport.ok) return transport;
  const http = transport.value;

  interface RefreshCycle { refresh?: Promise<Result<void>> }
  let currentCycle: RefreshCycle = {};

  function refresh(cycle: RefreshCycle): Promise<Result<void>> {
    // Requests that started together retain their cycle even if their first 401 arrives late.
    return cycle.refresh ??= http.request({ path: '/auth/refresh', method: 'POST', decode: decodeRefresh }).then(result => {
      currentCycle = {};
      if (isUnauthenticated(result)) options.onSessionExpired?.();
      return result;
    });
  }

  return { ok: true, value: {
    async request<T>(request: HttpRequest<T>): Promise<Result<T>> {
      const cycle = currentCycle;
      const initial = await http.request(request);
      if (request.signal?.aborted) return cancelled();
      if (!isUnauthenticated(initial) || request.refreshSession === false) return initial;

      const address = resolveUrl.value(request.path);
      if (!address.ok) return initial;
      let endpoint: string;
      try { endpoint = decodeURIComponent(address.value.endpoint).replace(/\/+$/, '').toLowerCase(); }
      catch { return initial; }
      if (authPaths.has(endpoint)) return initial;

      const refreshed = await waitForRequest(request.signal, () => refresh(cycle));
      if (!refreshed.ok) return refreshed;
      return http.request(request);
    },
  } };
}
