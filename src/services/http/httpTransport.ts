import { failure, type BackendError, type DomainErrorCode, type Result } from '../domain/contracts';
import type { JsonValue } from '../../types/common';
import { serializeSnapshot } from '../storage/snapshotCodec';
import { createHttpUrlResolver } from './httpUrl';
import { cancelled, waitForRequest } from './requestAbort';

export interface HttpRequest<T> {
  path: string;
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: JsonValue;
  signal?: AbortSignal;
  omitCredentials?: boolean;
  idempotencyKey?: string;
  refreshSession?: boolean;
  // Endpoint adapters validate and project their DTO. Undefined denotes an empty body.
  decode: (payload: unknown) => Result<T>;
}
export interface HttpTransport { request<T>(request: HttpRequest<T>): Promise<Result<T>> }
export interface HttpTransportOptions {
  baseUrl: string;
  fetch?: (url: string, init: RequestInit) => Promise<Response>;
  credentials?: RequestCredentials;
  cache?: RequestCache;
  timeoutMs?: number;
  readBackendErrors?: boolean;
  authentication?: (signal?: AbortSignal) => Pick<RequestInit, 'headers' | 'credentials'> |
    Promise<Pick<RequestInit, 'headers' | 'credentials'>>;
}
const invalidResponse = () => failure('invalid-response', 'The response could not be verified. Please try again.');
const timedOut = () => failure('request-timeout', 'The service took too long to respond. Please try again.', true);

function parseBackendError(raw: string): BackendError | undefined {
  let payload: unknown;
  try { payload = JSON.parse(raw); } catch { return; }
  if (!payload || typeof payload !== 'object' || !('error' in payload)) return;
  const error = payload.error;
  if (!error || typeof error !== 'object' || !('code' in error) || typeof error.code !== 'string' || !error.code ||
      !('message' in error) || typeof error.message !== 'string' || !('details' in error) || !Array.isArray(error.details)) return;
  const details: BackendError['details'] = [];
  for (const detail of error.details) {
    if (!detail || typeof detail.path !== 'string' || typeof detail.message !== 'string') return;
    details.push({ path: detail.path, message: detail.message, ...(typeof detail.code === 'string' ? { code: detail.code } : {}) });
  }
  return { code: error.code, message: error.message, details };
}

function httpError(status: number, raw?: string): Result<never> {
  let code: DomainErrorCode = 'http-failed';
  if (status === 400 || status === 422) code = 'validation';
  if (status === 401) code = 'unauthenticated';
  if (status === 403) code = 'forbidden';
  if (status === 404) code = 'not-found';
  if (status === 409) code = 'conflict';
  if (status >= 500) code = 'server-error';
  const messages: Partial<Record<DomainErrorCode, string>> = {
    validation: 'Check the supplied information and try again.', unauthenticated: 'Please sign in to continue.',
    forbidden: 'You do not have permission to perform this action.', 'not-found': 'This item is unavailable.',
    conflict: 'This information has changed. Refresh before trying again.',
  };
  const message = messages[code] ?? 'The request could not be completed. Please try again.';
  const retryable = status >= 500 || status === 429;
  if (raw === undefined) return failure(code, message, retryable);
  const backend = parseBackendError(raw);
  return { ok: false, error: { code, message: backend?.message ?? message, retryable, status, ...(backend && { backend }) } };
}

export function createHttpTransport(options: HttpTransportOptions): Result<HttpTransport> {
  const resolveUrl = createHttpUrlResolver(options.baseUrl);
  if (!resolveUrl.ok) return resolveUrl;
  if (options.timeoutMs !== undefined && (!Number.isFinite(options.timeoutMs) || options.timeoutMs <= 0)) {
    return failure('validation', 'A positive service timeout is required.');
  }
  return { ok: true, value: {
    async request<T>(request: HttpRequest<T>): Promise<Result<T>> {
      if (request.signal?.aborted) return cancelled();
      const address = resolveUrl.value(request.path);
      if (!address.ok) return address;
      const method = request.method ?? 'GET';
      if (!['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(method) || (method === 'GET' && request.body !== undefined))
        return failure('validation', 'This request could not be prepared.');
      let body: string | undefined;
      if (request.body !== undefined) {
        // Reuse the accepted descriptor-safe plain-JSON boundary instead of
        // implementing a second serializer that could execute custom toJSON.
        const serialized = serializeSnapshot(request.body); if (!serialized.ok) return serialized;
        body = serialized.value;
      }
      const controller = options.timeoutMs === undefined ? undefined : new AbortController();
      const signal = controller?.signal ?? request.signal;
      let timeout = false;
      const abortResult = () => timeout ? timedOut() : cancelled();
      const forwardAbort = () => controller?.abort();
      if (controller) request.signal?.addEventListener('abort', forwardAbort, { once: true });
      const timer = controller && setTimeout(() => {
        timeout = true;
        controller.abort();
      }, options.timeoutMs);
      try {
        return await waitForRequest(signal, async () => {
          let auth: Pick<RequestInit, 'headers' | 'credentials'>;
          try { auth = await options.authentication?.(signal) ?? {}; }
          catch { return signal?.aborted ? abortResult() : failure('unauthenticated', 'Please sign in to continue.'); }
          if (signal?.aborted) return abortResult();

          try {
            const headers = new Headers(auth.headers);
            headers.set('Accept', 'application/json');
            if(request.idempotencyKey){if(!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(request.idempotencyKey))return failure('validation','Invalid submission key.');headers.set('Idempotency-Key',request.idempotencyKey);}
            if (body !== undefined) headers.set('Content-Type', 'application/json');
            const response = await (options.fetch ?? globalThis.fetch)(address.value.url, {
              method, headers, body, credentials: request.omitCredentials ? 'omit' : options.credentials ?? auth.credentials ?? 'omit', signal, redirect: 'error',
              ...(options.cache && { cache: options.cache }),
            });
            if (signal?.aborted) return abortResult();
            if (!response.ok && !options.readBackendErrors) return httpError(response.status);
            const raw = response.status === 204 ? '' : await response.text();
            if (signal?.aborted) return abortResult();
            if (!response.ok) return httpError(response.status, raw);

            let decoded: Result<T>;
            try { decoded = request.decode(raw.trim() === '' ? undefined : JSON.parse(raw)); }
            catch { return invalidResponse(); }
            if (signal?.aborted) return abortResult();
            return decoded.ok ? decoded : invalidResponse();
          } catch (error) {
            if (signal?.aborted) return abortResult();
            if (error instanceof Error && error.name === 'AbortError') return cancelled();
            return failure('network-failed', 'The service could not be reached. Please try again.', true);
          }
        }, abortResult);
      } finally {
        if (timer !== undefined) clearTimeout(timer);
        if (controller) request.signal?.removeEventListener('abort', forwardAbort);
      }
    },
  } };
}
