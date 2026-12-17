import { describe, expect, it, vi } from 'vitest';
import { createApiTransport } from '../../http/apiTransport';
import { createApiRepositoryAccessFactory } from '../provider';
import {
  attemptId, catalogueError, catalogueJson, cataloguePage, catalogueSectionId, catalogueTestId,
  coverImageUrl, sectionDto, submittedAt, testDetailDto, testDto,
} from '../../../test/practiceCatalogueFixtures';

const studentId = '475d29f0-a68d-4fed-9cf1-44a9ad35221c';
const profile = { id: studentId, email: 'student@example.test', role: 'STUDENT', status: 'ACTIVE', displayName: null, avatarUrl: null, createdAt: submittedAt, updatedAt: submittedAt };
const me = '/api/v1/users/me';
const refresh = '/api/v1/auth/refresh';

function setup(student = false, timeoutMs?: number) {
  const fetch = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
  const expired = vi.fn();
  const transport = createApiTransport({ baseUrl: '/api/v1', fetch, timeoutMs, onSessionExpired: expired });
  if (!transport.ok) throw new Error(transport.error.message);
  const access = createApiRepositoryAccessFactory(transport.value)(() => student ? { userId: studentId, role: 'student' } : null);
  return { fetch, access, expired, catalogue: access.practiceCatalogue! };
}

describe('Practice Catalogue repository', () => {
  it('maps published test metadata and sends only documented test filters', async () => {
    const { fetch, catalogue, access } = setup();
    fetch.mockResolvedValueOnce(catalogueJson(cataloguePage([{ ...testDto, answer: 'extra field', myLastAttempt: { id: attemptId, band: 6.5, submittedAt } }], 2, 21)));
    expect(await catalogue.listTests({ skill: 'Reading', page: 2, q: 'geology & science' })).toEqual({
      ok: true, value: { items: [{
        id: catalogueTestId, skill: 'Reading', title: 'Synthetic test', topic: 'Science', coverUrl: coverImageUrl,
        createdAt: submittedAt, questionCount: 40, lastAttempt: null,
      }], page: 2, total: 21, pageSize: 20 },
    });
    expect(fetch).toHaveBeenCalledWith('/api/v1/practice/tests?page=2&pageSize=20&skill=READING&q=geology+%26+science',
      expect.objectContaining({ method: 'GET', credentials: 'omit', cache: 'no-store' }));
    expect(await access.repositories.attempts.start(catalogueTestId, { expectedRevision: 0, operationId: 'deferred' }))
      .toMatchObject({ ok: false, error: { code: 'unsupported' } });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('maps Listening sections and handles a standalone section without leaking unsafe cover URLs', async () => {
    const { fetch, catalogue } = setup();
    fetch.mockResolvedValueOnce(catalogueJson(cataloguePage([{ ...sectionDto, skill: 'LISTENING', part: 4, coverImageUrl: 'javascript:invalid' }])))
      .mockResolvedValueOnce(catalogueJson({ ...sectionDto, part: null, practiceTest: null, extra: 'discarded' }));
    expect(await catalogue.listSections({ skill: 'Listening', page: 1, q: 'coast', part: 4, questionType: 'GAP_FILLING' }))
      .toMatchObject({ ok: true, value: { items: [{
        skill: 'Listening', part: 4, coverUrl: null, questionTypes: ['GAP_FILLING'], test: { id: catalogueTestId },
      }] } });
    expect(fetch.mock.calls[0][0]).toBe('/api/v1/practice/sections?page=1&pageSize=20&skill=LISTENING&q=coast&part=4&questionType=GAP_FILLING');
    expect(await catalogue.section(catalogueSectionId)).toEqual({ ok: true, value: {
      id: catalogueSectionId, skill: 'Reading', title: sectionDto.title, coverUrl: null, questionCount: 13,
      part: null, test: null, questionTypes: ['GAP_FILLING'], lastAttempt: null,
    } });
    expect(fetch.mock.calls[1][0]).toBe(`/api/v1/practice/sections/${catalogueSectionId}`);
  });

  it('projects ordered test sections and Backend countdown choices', async () => {
    const { fetch, catalogue } = setup();
    const extraPart = { ...testDetailDto.sections[0], id: attemptId, part: 3, title: 'Third passage' };
    fetch.mockResolvedValueOnce(catalogueJson({ ...testDetailDto, sections: [...testDetailDto.sections, extraPart] }));
    expect(await catalogue.test(catalogueTestId)).toMatchObject({ ok: true, value: {
      id: catalogueTestId, timeLimit: testDetailDto.timeLimit,
      parts: [{ id: catalogueSectionId, part: 2, questionCount: 13 }, { id: attemptId, part: 3, title: 'Third passage' }],
    } });
    expect(fetch.mock.calls[0][0]).toBe(`/api/v1/practice/tests/${catalogueTestId}`);
  });

  it.each([
    { page: 0 },
    { items: [{ ...sectionDto, questionTypes: ['UNKNOWN_TYPE'] }] },
    { items: [{ ...sectionDto, skill: 'WRITING' }] },
    { items: [{ ...sectionDto, myLastAttempt: undefined }] },
  ])('rejects unsupported response data (%j)', async change => {
    const { fetch, catalogue } = setup();
    fetch.mockResolvedValueOnce(catalogueJson({ ...cataloguePage([sectionDto]), ...change }));
    expect(await catalogue.listSections({ skill: 'Reading', page: 1 })).toMatchObject({ ok: false, error: { code: 'invalid-response' } });
  });

  it('distinguishes empty results, malformed links, and Backend 404', async () => {
    const { fetch, catalogue } = setup();
    fetch.mockResolvedValueOnce(catalogueJson(cataloguePage([]))).mockResolvedValueOnce(catalogueError(404, 'NOT_FOUND'));
    expect(await catalogue.listSections({ skill: 'Reading', page: 1 })).toEqual({ ok: true, value: cataloguePage([]) });
    expect(await catalogue.test('../attempts')).toMatchObject({ ok: false, error: { code: 'not-found' } });
    expect(await catalogue.test(catalogueTestId)).toMatchObject({ ok: false, error: { code: 'not-found', status: 404 } });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('refreshes the Student session before reading an optionally authenticated endpoint', async () => {
    const { fetch, catalogue } = setup(true);
    fetch.mockResolvedValueOnce(catalogueError(401, 'UNAUTHENTICATED')).mockResolvedValueOnce(catalogueJson({ message: 'Refreshed' }))
      .mockResolvedValueOnce(catalogueJson(profile))
      .mockResolvedValueOnce(catalogueJson({ ...sectionDto, myLastAttempt: { id: attemptId, score: 9, maxScore: 13, submittedAt } }))
      .mockResolvedValueOnce(catalogueJson(profile));
    expect(await catalogue.section(catalogueSectionId)).toMatchObject({
      ok: true, value: { lastAttempt: { id: attemptId, score: 9, maxScore: 13, submittedAt } },
    });
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([me, refresh, me, `/api/v1/practice/sections/${catalogueSectionId}`, me]);
    expect(fetch.mock.calls.every(([, init]) => init.credentials === 'include')).toBe(true);
  });

  it('withholds personalized data if the account changes while reading the catalogue', async () => {
    const { fetch, catalogue } = setup(true);
    fetch.mockResolvedValueOnce(catalogueJson(profile))
      .mockResolvedValueOnce(catalogueJson({ ...testDetailDto, myLastAttempt: { id: attemptId, band: 6.5, submittedAt } }))
      .mockResolvedValueOnce(catalogueJson({ ...profile, id: catalogueTestId }));
    expect(await catalogue.test(catalogueTestId)).toMatchObject({ ok: false, error: { code: 'invalid-state' } });
  });

  it.each([[401, 'UNAUTHENTICATED', 'unauthenticated'], [403, 'FORBIDDEN', 'forbidden']])(
    'reports public HTTP %s without refreshing or expiring an account', async (status, code, expected) => {
      const { fetch, catalogue, expired } = setup();
      fetch.mockResolvedValueOnce(catalogueError(Number(status), String(code)));
      expect(await catalogue.listSections({ skill: 'Reading', page: 1 })).toMatchObject({ ok: false, error: { code: expected, status } });
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(expired).not.toHaveBeenCalled();
    },
  );

  it('propagates request timeout without misreporting it as an empty page', async () => {
    vi.useFakeTimers();
    try {
      const { fetch, catalogue } = setup(false, 100);
      fetch.mockReturnValue(new Promise(() => {}));
      const pending = catalogue.listTests({ skill: 'Reading', page: 1 });
      await vi.advanceTimersByTimeAsync(100);
      expect(await pending).toMatchObject({ ok: false, error: { code: 'request-timeout', retryable: true } });
      expect(fetch.mock.calls[0][1].signal?.aborted).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});
