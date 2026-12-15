import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '../../App';
import { router } from '../../app/router';
import { createApiRepositoryAccessFactory } from '../../services/repositories/provider';

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('API runtime composition', () => {
  it('boots the real app as a guest, gates deferred routes and leaves browser storage alone', async () => {
    vi.stubEnv('MODE', 'api');
    vi.stubEnv('VITE_API_BASE_URL', '/api/v1');
    // Browser navigation uses one AbortSignal implementation. JSDOM's signal
    // and Node's Request come from different Web API implementations in Vitest.
    vi.stubGlobal('Request', class extends Request {
      constructor(input: RequestInfo | URL, init?: RequestInit) {
        super(input, { ...init, signal: undefined });
      }
    });
    await router.navigate('/');
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    const read = vi.spyOn(Storage.prototype, 'getItem');
    const write = vi.spyOn(Storage.prototype, 'setItem');
    render(<App />);

    expect(await screen.findByText(/you are browsing as a guest/i)).toBeVisible();
    expect(screen.queryByText('Hotel Booking')).not.toBeInTheDocument();

    await act(async () => { await router.navigate('/practice/reading'); });
    expect(screen.getByText(/practice is not integrated/i)).toBeVisible();

    await act(async () => { await router.navigate('/workspace/admin/question-bank'); });
    expect(await screen.findByText(/authentication is not integrated/i)).toBeVisible();
    expect(router.state.location.pathname).toBe('/login');
    expect(screen.queryByLabelText(/password/i)).not.toBeInTheDocument();

    expect(fetch).not.toHaveBeenCalled();
    expect(read).not.toHaveBeenCalled();
    expect(write).not.toHaveBeenCalled();
  });

  it('reports an invalid API configuration without attempting to start the router', async () => {
    vi.stubEnv('MODE', 'api');
    vi.stubEnv('VITE_API_BASE_URL', '//invalid.test/api/v1');
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'API configuration error' })).toBeVisible();
    expect(screen.getByRole('alert')).toHaveTextContent(/valid service address/i);
  });

  it('injects the API transport through the repository access contract and returns explicit unsupported results', async () => {
    const transport = { request: vi.fn() };
    const access = createApiRepositoryAccessFactory(transport)(() => null);
    expect(access.apiTransport).toBe(transport);
    expect(await access.repositories.users.me()).toMatchObject({ ok: false, error: { code: 'unsupported' } });
    expect(await access.reads.attempts.catalog()).toMatchObject({ ok: false, error: { code: 'unsupported' } });
    expect(await access.repositories.notifications.markAllRead({ expectedRevision: 0, operationId: 'synthetic' }))
      .toMatchObject({ ok: false, error: { code: 'unsupported' } });
    expect(transport.request).not.toHaveBeenCalled();
  });
});
