import { describe, expect, it, vi } from 'vitest';
import { createApiAuthService } from '../apiAuthService';
import { createApiTransport } from '../../http/apiTransport';
import { createApiRepositoryAccessFactory } from '../../repositories/provider';

const id = '57b59343-d1a5-4204-8e14-7a0a2bdfd1e1';
const profile = {
  id, email: 'api@example.test', role: 'ADMIN', status: 'ACTIVE', displayName: null, avatarUrl: null,
  createdAt: '2026-12-11T10:00:00Z', updatedAt: '2026-12-11T10:00:00Z',
};
const json = (payload: unknown) => new Response(JSON.stringify(payload));

function setup(timeoutMs?: number) {
  const fetch = vi.fn<(path: string, options: RequestInit) => Promise<Response>>();
  const result = createApiTransport({ baseUrl: '/api/v1', fetch, timeoutMs });
  if (!result.ok) throw new Error(result.error.message);
  return { auth: createApiAuthService(result.value), transport: result.value, fetch };
}

describe('API authentication adapter', () => {
  it.each([{ role: 'admin' }, { role: 'SUPERADMIN' }, { status: 'BLOCKED' }, { createdAt: 'invalid' }, { displayName: undefined }])(
    'rejects an invalid official profile (%j)', async change => {
      const { auth, fetch } = setup();
      fetch.mockResolvedValueOnce(json({ ...profile, ...change }));
      expect(await auth.me()).toMatchObject({ ok: false, error: { code: 'invalid-response' } });
    },
  );

  it('projects only official account fields and uses the email when the display name is absent', async () => {
    const { auth, fetch } = setup();
    fetch.mockResolvedValueOnce(json(profile));
    expect(await auth.me()).toEqual({ ok: true, value: {
      id, email: profile.email, name: profile.email, role: 'admin', status: 'active', label: 'Administrator',
      createdAt: Date.parse(profile.createdAt), updatedAt: Date.parse(profile.updatedAt),
      profile: { joinedAt: Date.parse(profile.createdAt), avatarUrl: null },
    } });
  });

  it('reports a login timeout without retrying a credential submission', async () => {
    vi.useFakeTimers();
    try {
      const { auth, fetch } = setup(100);
      fetch.mockReturnValue(new Promise(() => {}));
      const result = auth.login(profile.email, 'synthetic-password');
      await vi.advanceTimersByTimeAsync(100);
      expect(await result).toMatchObject({ ok: false, error: { code: 'request-timeout' } });
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(fetch.mock.calls[0][1].signal?.aborted).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('API repository account scope', () => {
  it('uses the official profile and returns explicit errors for guest and deferred operations', async () => {
    const { transport, fetch } = setup();
    const createAccess = createApiRepositoryAccessFactory(transport);
    const guest = createAccess(() => null);
    expect(await guest.repositories.users.me()).toMatchObject({ ok: false, error: { code: 'unauthenticated' } });
    expect(await guest.reads.attempts.catalog()).toMatchObject({ ok: false, error: { code: 'unsupported' } });
    expect(await guest.repositories.notifications.markAllRead({ expectedRevision: 0, operationId: 'synthetic' }))
      .toMatchObject({ ok: false, error: { code: 'unsupported' } });
    expect(fetch).not.toHaveBeenCalled();
    const admin = createAccess(() => ({ userId: id, role: 'admin' }));
    fetch.mockResolvedValueOnce(json(profile));
    expect(await admin.repositories.users.me()).toMatchObject({ ok: true, value: { id, role: 'admin' } });
    fetch.mockResolvedValueOnce(json({ ...profile, role: 'TEACHER' }));
    expect(await admin.repositories.users.me()).toMatchObject({ ok: false, error: { code: 'invalid-state' } });
  });

  it('rejects reads from an obsolete account scope even when the underlying response succeeds', async () => {
    const { transport, fetch } = setup();
    let respond!: (response: Response) => void;
    fetch.mockReturnValueOnce(new Promise(resolve => { respond = resolve; }));
    let current = true;
    const access = createApiRepositoryAccessFactory(transport)(() => ({ userId: id, role: 'admin' }), () => current);
    const old = access.repositories.users.me();
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    current = false;
    respond(json(profile));
    expect(await old).toMatchObject({ ok: false, error: { code: 'request-cancelled' } });
    expect(await access.repositories.users.me()).toMatchObject({ ok: false, error: { code: 'request-cancelled' } });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
