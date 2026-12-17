import { failure, type DomainError, type Result } from '../domain/contracts';
import { createHttpTransport, type HttpRequest, type HttpTransport, type HttpTransportOptions } from './httpTransport';
import { createHttpUrlResolver } from './httpUrl';
import { cancelled, waitForRequest } from './requestAbort';

const authPaths = new Set(['/auth/login', '/auth/register', '/auth/refresh', '/auth/logout']);

export function isSessionExpired(error: DomainError) {
  return error.status === 401 && error.backend?.code === 'UNAUTHENTICATED';
}

export function decodeAuthMessage(payload: unknown): Result<void> {
  return payload && typeof payload === 'object' && 'message' in payload && typeof payload.message === 'string'
    ? { ok: true, value: undefined }
    : failure('invalid-response', 'Invalid authentication response.');
}

export interface ApiTransportOptions extends Pick<HttpTransportOptions, 'baseUrl' | 'fetch' | 'timeoutMs'> {
  onSessionExpired?: () => void;
}

export interface ApiTransport extends HttpTransport {
  changeSession<T>(operation: (transport: HttpTransport) => Promise<Result<T>>): Promise<Result<T>>;
}

export function createApiTransport(options: ApiTransportOptions): Result<ApiTransport> {
  if (!options.baseUrl.startsWith('/')) return failure('validation', 'The API requires a same-origin base path.');
  const resolveUrl = createHttpUrlResolver(options.baseUrl);
  if (!resolveUrl.ok) return resolveUrl;
  const transport = createHttpTransport({
    baseUrl: options.baseUrl,
    fetch: options.fetch,
    credentials: 'include',
    cache: 'no-store',
    readBackendErrors: true,
    // Allow the first request to complete during a Render cold start.
    timeoutMs: options.timeoutMs ?? 70_000,
  });
  if (!transport.ok) return transport;
  const http = transport.value;

  interface RefreshCycle { refresh?: Promise<Result<void>> }
  let currentCycle: RefreshCycle = {};
  let generation = 0;
  let changingSession = false;

  function refresh(cycle: RefreshCycle, started: number): Promise<Result<void>> {
    // Requests that started together retain their cycle even if their first 401 arrives late.
    return cycle.refresh ??= http.request({ path: '/auth/refresh', method: 'POST', decode: decodeAuthMessage }).then(result => {
      if (started === generation) {
        currentCycle = {};
        if (!result.ok && isSessionExpired(result.error)) options.onSessionExpired?.();
      }
      return result;
    });
  }

  return { ok: true, value: {
    async changeSession<T>(operation: (transport: HttpTransport) => Promise<Result<T>>) {
      if (changingSession) return failure('not-ready', 'An account request is already in progress.');
      changingSession = true;
      const pendingRefresh = currentCycle.refresh;
      generation++;
      currentCycle = {};
      try {
        // Let the browser apply any refresh cookie before login/logout writes its cookies.
        await pendingRefresh;
        return await operation(http);
      } finally {
        changingSession = false;
      }
    },
    async request<T>(request: HttpRequest<T>): Promise<Result<T>> {
      if (changingSession) return cancelled();
      const started = generation;
      const cycle = currentCycle;
      const initial = await http.request(request);
      const obsolete = () => started !== generation || request.signal?.aborted;
      if (obsolete()) return cancelled();
      if (initial.ok || !isSessionExpired(initial.error) || request.refreshSession === false || request.omitCredentials) return initial;

      const address = resolveUrl.value(request.path);
      if (!address.ok) return initial;
      let endpoint: string;
      try { endpoint = decodeURIComponent(address.value.endpoint).replace(/\/+$/, '').toLowerCase(); }
      catch { return initial; }
      if (authPaths.has(endpoint)) return initial;

      const refreshed = await waitForRequest(request.signal, () => refresh(cycle, started));
      if (obsolete()) return cancelled();
      if (!refreshed.ok) return refreshed;
      const retried = await http.request(request);
      return obsolete() ? cancelled() : retried;
    },
  } };
}
