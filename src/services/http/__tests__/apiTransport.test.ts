import { describe, expect, it, vi } from 'vitest';
import { failure } from '../../domain/contracts';
import { createApiTransport, type ApiTransportOptions } from '../apiTransport';
import { createHttpUrlResolver } from '../httpUrl';

const baseUrl = '/api/v1';
const me = '/users/me';
const refresh = '/api/v1/auth/refresh';
const decode = (payload: unknown) => ({ ok: true as const, value: payload });
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), {
  status, headers: { 'Content-Type': 'application/json' },
});
const unauthenticated = () => json({ error: { code: 'UNAUTHENTICATED', message: 'Sign in required', details: [] } }, 401);

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(complete => { resolve = complete; });
  return { promise, resolve };
}

function setup(options: Omit<ApiTransportOptions, 'baseUrl' | 'fetch'> = {}) {
  const fetch = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
  const result = createApiTransport({ baseUrl, fetch, ...options });
  if (!result.ok) throw new Error(result.error.message);
  return { transport: result.value, fetch };
}

describe('API URL resolution', () => {
  it.each([
    ['/users/me', '/api/v1/users/me'],
    ['users/me', '/api/v1/users/me'],
    ['/api/v1/users/me', '/api/v1/users/me'],
    ['api/v1/users/me?page=2', '/api/v1/users/me?page=2'],
    ['/api/v1?page=2', '/api/v1?page=2'],
    ['/api/v11/items', '/api/v1/api/v11/items'],
  ])('resolves %s to %s for both base spellings', (path, url) => {
    for (const base of [baseUrl, `${baseUrl}/`]) {
      const resolver = createHttpUrlResolver(base);
      if (!resolver.ok) throw new Error(resolver.error.message);
      expect(resolver.value(path)).toMatchObject({ ok: true, value: { url } });
    }
  });

  it.each(['https://external.test/api/v1', '//external.test/api/v1', '/\\external.test', '/api/v1?token=hidden'])('rejects invalid API base %s', badBase => {
    expect(createApiTransport({ baseUrl: badBase })).toMatchObject({ ok: false, error: { code: 'validation' } });
  });

  it.each(['/api/v1/../private', '/api/v1/%2e%2e/private', '//external.test/api/v1/users/me'])('rejects resource %s before fetching', async path => {
    const { fetch, transport } = setup();
    expect(await transport.request({ path, decode })).toMatchObject({ ok: false, error: { code: 'validation' } });
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('API HTTP transport', () => {
  it('sends JSON and browser credentials without supplying Origin or Authorization', async () => {
    const { fetch, transport } = setup();
    const body = { name: 'Synthetic', enabled: false };
    fetch.mockResolvedValueOnce(json({ id: 'created' }, 201));
    expect(await transport.request({ path: '/admin/practice-tests', method: 'POST', body, decode })).toEqual({ ok: true, value: { id: 'created' } });
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe('/api/v1/admin/practice-tests');
    expect(init).toMatchObject({ method: 'POST', credentials: 'include', redirect: 'error', body: JSON.stringify(body) });
    const headers = new Headers(init.headers);
    expect(headers.get('Accept')).toBe('application/json');
    expect(headers.get('Content-Type')).toBe('application/json');
    expect(headers.has('Origin')).toBe(false);
    expect(headers.has('Authorization')).toBe(false);
  });

  it('passes undefined to the decoder for HTTP 204 without reading a body', async () => {
    const { fetch, transport } = setup();
    const response = new Response(null, { status: 204 });
    const read = vi.spyOn(response, 'text');
    fetch.mockResolvedValueOnce(response);
    expect(await transport.request({ path: '/admin/practice-tests/synthetic', method: 'DELETE', decode })).toEqual({ ok: true, value: undefined });
    expect(read).not.toHaveBeenCalled();
  });

  it('keeps documented backend code, message and field details while mapping the domain category', async () => {
    const { fetch, transport } = setup();
    const details = [{ path: 'email', message: 'Invalid email', code: 'INVALID_EMAIL' }];
    const backend = { code: 'VALIDATION_FAILED', message: 'Request is invalid', details };
    fetch.mockResolvedValueOnce(json({ error: { ...backend, internal: 'private' } }, 400));
    expect(await transport.request({ path: '/auth/login', method: 'POST', decode })).toEqual({
      ok: false, error: { code: 'validation', message: backend.message, retryable: false, status: 400, backend },
    });
  });

  it('preserves ORIGIN_NOT_ALLOWED and does not refresh a forbidden request', async () => {
    const { fetch, transport } = setup();
    const backend = { code: 'ORIGIN_NOT_ALLOWED', message: 'Request origin is not allowed', details: [] };
    fetch.mockResolvedValueOnce(json({ error: backend }, 403));
    expect(await transport.request({ path: '/auth/login', method: 'POST', decode })).toMatchObject({
      ok: false, error: { code: 'forbidden', status: 403, backend },
    });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('returns a safe status-based error when a proxy returns HTML', async () => {
    const { fetch, transport } = setup();
    fetch.mockResolvedValueOnce(new Response('<html>private proxy error</html>', { status: 503 }));
    const result = await transport.request({ path: me, decode });
    expect(result).toMatchObject({ ok: false, error: { code: 'server-error', status: 503, retryable: true } });
    expect(JSON.stringify(result)).not.toContain('private');
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('maps network errors without retrying', async () => {
    const { fetch, transport } = setup();
    fetch.mockRejectedValueOnce(new TypeError('private network error'));
    expect(await transport.request({ path: me, decode })).toEqual(failure('network-failed', 'The service could not be reached. Please try again.', true));
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('times out across response-body reads even if the body ignores abort', async () => {
    vi.useFakeTimers();
    try {
      const { fetch, transport } = setup({ timeoutMs: 200 });
      const response = json({ id: 'late' });
      const body = deferred<string>();
      vi.spyOn(response, 'text').mockReturnValue(body.promise);
      fetch.mockResolvedValueOnce(response);
      const decoder = vi.fn(decode);
      const request = transport.request({ path: me, decode: decoder });
      await vi.advanceTimersByTimeAsync(200);
      expect(await request).toMatchObject({ ok: false, error: { code: 'request-timeout', retryable: true } });
      expect(fetch.mock.calls[0][1].signal?.aborted).toBe(true);
      body.resolve('{"id":"late"}');
      await vi.runAllTimersAsync();
      expect(decoder).not.toHaveBeenCalled();
    } finally { vi.useRealTimers(); }
  });
});

describe('API session refresh', () => {
  it('shares one refresh across concurrent 401s, including a 401 delivered after refresh completes', async () => {
    const { fetch, transport } = setup();
    const late = deferred<Response>();
    fetch.mockResolvedValueOnce(unauthenticated()).mockReturnValueOnce(late.promise)
      .mockResolvedValueOnce(json({ message: 'Refreshed' }))
      .mockResolvedValueOnce(json({ id: 'first' })).mockResolvedValueOnce(json({ id: 'second' }));

    const first = transport.request({ path: me, decode });
    const second = transport.request({ path: '/practice/attempts?page=2', decode });
    expect(await first).toEqual({ ok: true, value: { id: 'first' } });
    late.resolve(unauthenticated());
    expect(await second).toEqual({ ok: true, value: { id: 'second' } });
    expect(fetch.mock.calls.map(([path]) => path)).toEqual([
      '/api/v1/users/me', '/api/v1/practice/attempts?page=2', refresh, '/api/v1/users/me', '/api/v1/practice/attempts?page=2',
    ]);
    expect(fetch.mock.calls[2][1]).toMatchObject({ method: 'POST', credentials: 'include', body: undefined });
    expect(fetch.mock.calls.every(([, init]) => init.credentials === 'include')).toBe(true);
  });

  it('retries a protected request only once after successful refresh, retaining its method and body', async () => {
    const { fetch, transport } = setup();
    fetch.mockResolvedValueOnce(unauthenticated()).mockResolvedValueOnce(json({ message: 'Refreshed' })).mockResolvedValueOnce(unauthenticated());
    const request = { path: '/practice/attempts', method: 'POST' as const, body: { target: 'synthetic' }, decode };
    expect(await transport.request(request)).toMatchObject({ ok: false, error: { code: 'unauthenticated' } });
    expect(fetch).toHaveBeenCalledTimes(3);
    const [initialUrl, initialOptions] = fetch.mock.calls[0];
    const [retryUrl, retryOptions] = fetch.mock.calls[2];
    expect(retryUrl).toBe(initialUrl);
    expect(retryOptions).toMatchObject({ method: initialOptions.method, body: initialOptions.body });
  });

  it.each(['auth/login', '/api/v1/auth/register', '/auth/refresh', '/api/v1/Auth/Logout/?test=1'])('never auto-refreshes %s', async path => {
    const { fetch, transport } = setup();
    fetch.mockResolvedValueOnce(unauthenticated());
    expect(await transport.request({ path, method: 'POST', decode })).toMatchObject({ ok: false, error: { code: 'unauthenticated' } });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('requires the exact backend error code and allows callers to opt out', async () => {
    const { fetch, transport } = setup();
    fetch.mockResolvedValueOnce(json({ error: { code: 'INVALID_CREDENTIALS', message: 'Invalid credentials', details: [] } }, 401))
      .mockResolvedValueOnce(new Response('invalid', { status: 401 }))
      .mockResolvedValueOnce(unauthenticated());
    await transport.request({ path: me, decode });
    await transport.request({ path: me, decode });
    await transport.request({ path: me, refreshSession: false, decode });
    expect(fetch.mock.calls.map(([path]) => path)).toEqual(Array(3).fill('/api/v1/users/me'));
  });

  it('signals expiry once and does not retry either waiting request when refresh returns 401', async () => {
    const onSessionExpired = vi.fn();
    const { fetch, transport } = setup({ onSessionExpired });
    const pending = deferred<Response>();
    fetch.mockResolvedValueOnce(unauthenticated()).mockResolvedValueOnce(unauthenticated()).mockReturnValueOnce(pending.promise);
    const requests = [transport.request({ path: me, decode }), transport.request({ path: me, decode })];
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(3));
    pending.resolve(unauthenticated());
    for (const result of await Promise.all(requests)) {
      expect(result).toMatchObject({ ok: false, error: { code: 'unauthenticated', backend: { code: 'UNAUTHENTICATED' } } });
    }
    expect(onSessionExpired).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('propagates a refresh origin rejection and leaves the session expiry callback untouched', async () => {
    const onSessionExpired = vi.fn();
    const { fetch, transport } = setup({ onSessionExpired });
    fetch.mockResolvedValueOnce(unauthenticated()).mockResolvedValueOnce(json({
      error: { code: 'ORIGIN_NOT_ALLOWED', message: 'Origin rejected', details: [] },
    }, 403));
    expect(await transport.request({ path: me, decode })).toMatchObject({ ok: false, error: { status: 403, backend: { code: 'ORIGIN_NOT_ALLOWED' } } });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(onSessionExpired).not.toHaveBeenCalled();
  });

  it('keeps an authenticated principal on a protected request that returns FORBIDDEN', async () => {
    const onSessionExpired = vi.fn();
    const { fetch, transport } = setup({ onSessionExpired });
    fetch.mockResolvedValueOnce(json({ error: { code: 'FORBIDDEN', message: 'Forbidden', details: [] } }, 403));
    expect(await transport.request({ path: '/admin/practice-tests', decode })).toMatchObject({
      ok: false, error: { code: 'forbidden', status: 403 },
    });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(onSessionExpired).not.toHaveBeenCalled();
  });

  it.each([200, 401, 500])('waits for in-flight refresh (HTTP %i) before clearing cookies and supersedes waiters', async status => {
    const onSessionExpired = vi.fn();
    const { fetch, transport } = setup({ onSessionExpired });
    const pending = deferred<Response>();
    fetch.mockResolvedValueOnce(unauthenticated()).mockReturnValueOnce(pending.promise)
      .mockResolvedValueOnce(json({ message: 'Logged out' }));

    const protectedRequest = transport.request({ path: me, decode });
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    const logout = transport.changeSession(http => http.request({ path: '/auth/logout', method: 'POST', decode }));
    expect(await transport.request({ path: me, decode })).toMatchObject({ ok: false, error: { code: 'request-cancelled' } });
    expect(fetch).toHaveBeenCalledTimes(2);
    pending.resolve(status === 401 ? unauthenticated() : json({ message: 'Refresh response' }, status));
    expect(await protectedRequest).toMatchObject({ ok: false, error: { code: 'request-cancelled' } });
    expect(await logout).toMatchObject({ ok: true });
    expect(fetch.mock.calls.map(([path]) => path)).toEqual(['/api/v1/users/me', refresh, '/api/v1/auth/logout']);
    expect(onSessionExpired).not.toHaveBeenCalled();
  });

  it.each([true, false])('discards a late response from the old account after logout and login (late success=%s)', async lateSuccess => {
    const onSessionExpired = vi.fn();
    const { fetch, transport } = setup({ onSessionExpired });
    const pending = deferred<Response>();
    fetch.mockReturnValueOnce(pending.promise).mockResolvedValueOnce(json({ message: 'Logged out' }))
      .mockResolvedValueOnce(json({ id: 'next' })).mockResolvedValueOnce(json({ id: 'next' }));
    const old = transport.request({ path: me, decode });
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    await transport.changeSession(http => http.request({ path: '/auth/logout', method: 'POST', decode }));
    await transport.changeSession(http => http.request({ path: '/auth/login', method: 'POST', decode }));
    pending.resolve(lateSuccess ? json({ id: 'old' }) : unauthenticated());
    expect(await old).toMatchObject({ ok: false, error: { code: 'request-cancelled' } });
    expect(await transport.request({ path: me, decode })).toEqual({ ok: true, value: { id: 'next' } });
    expect(fetch.mock.calls.map(([path]) => path)).toEqual(['/api/v1/users/me', '/api/v1/auth/logout', '/api/v1/auth/login', '/api/v1/users/me']);
    expect(onSessionExpired).not.toHaveBeenCalled();
  });

  it('cancels a retried response that arrives after logout', async () => {
    const { fetch, transport } = setup();
    const pending = deferred<Response>();
    fetch.mockResolvedValueOnce(unauthenticated()).mockResolvedValueOnce(json({ message: 'Refreshed' }))
      .mockReturnValueOnce(pending.promise).mockResolvedValueOnce(json({ message: 'Logged out' }));
    const old = transport.request({ path: me, decode });
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(3));
    await transport.changeSession(http => http.request({ path: '/auth/logout', method: 'POST', decode }));
    pending.resolve(json({ id: 'old' }));
    expect(await old).toMatchObject({ ok: false, error: { code: 'request-cancelled' } });
  });

  it('cancels one waiter promptly without aborting the shared refresh or retrying the cancelled request', async () => {
    const { fetch, transport } = setup();
    const pending = deferred<Response>();
    fetch.mockResolvedValueOnce(unauthenticated()).mockResolvedValueOnce(unauthenticated())
      .mockReturnValueOnce(pending.promise).mockResolvedValueOnce(json({ id: 'other' }));
    const controller = new AbortController();
    const first = transport.request({ path: me, signal: controller.signal, decode });
    const second = transport.request({ path: '/practice/attempts', decode });
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(3));
    controller.abort();
    expect(await first).toMatchObject({ ok: false, error: { code: 'request-cancelled' } });
    expect(fetch.mock.calls[2][1].signal?.aborted).toBe(false);
    pending.resolve(json({ message: 'Refreshed' }));
    expect(await second).toEqual({ ok: true, value: { id: 'other' } });
    expect(fetch.mock.calls.map(([path]) => path)).toEqual(['/api/v1/users/me', '/api/v1/practice/attempts', refresh, '/api/v1/practice/attempts']);
  });
});
