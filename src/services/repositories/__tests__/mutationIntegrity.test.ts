import { describe, expect, it, vi } from 'vitest';
import { failure, type DomainRepositories, type Principal, type Result } from '../../domain/contracts';
import { createRepositoryFixture } from '../mockFixtures';
import { createMockRepositoryAccess } from '../revisionAccess';
import { createMockRepositories } from '../mockRepositories';
import { deferred, repositoryHarness } from '../../../test/repositoryHarness';

const admin: Principal = { userId: 'fixture:admin', role: 'admin' };
const student: Principal = { userId: 'fixture:student:a', role: 'student' };
const write = (revision = 0, operationId = `mutation:${revision}`) => ({ expectedRevision: revision, operationId });
const value = <T>(r: Result<T>): T => { expect(r.ok).toBe(true); if (!r.ok) throw new Error(r.error.code); return r.value; };
function applicationFixture() {
  const f = createRepositoryFixture(); f.users[2].status = 'pending';
  f.applications = [{ id: 'application:distinct-from-account', ownerId: f.users[2].id, first: 'Synthetic', last: 'Applicant',
    email: 'applicant@example.test', qualification: 'Synthetic qualification', status: 'pending', submittedAt: 1, evidence: 'PRIVATE PROOF PAYLOAD' }];
  return f;
}
function draftFixture() {
  const f = createRepositoryFixture(); f.forumPosts[0].status = 'draft'; f.forumPosts[0].submissionId = f.submissions[0].id;
  f.submissions[0].relatedForumPostId = f.forumPosts[0].id; f.submissions[0].status = 'draft'; f.grading = [];
  return f;
}
function setup(fixture = createRepositoryFixture(), initial: Principal | null = admin) {
  const h = repositoryHarness(fixture); let principal = initial;
  const access = createMockRepositoryAccess({ storage: h.storage, resolvePrincipal: () => principal, enableMutationWorkflows: true });
  return { ...h, ...access, switchTo: (p: Principal | null) => { principal = p; } };
}
const mutations: [string, () => ReturnType<typeof createRepositoryFixture>, Principal, (r: DomainRepositories, revision?: number) => Promise<Result<unknown>>][] = [
  ['status', createRepositoryFixture, admin, (r, rev = 0) => r.users.setStatus('fixture:student:a', 'blocked', write(rev))],
  ['approval', applicationFixture, admin, (r, rev = 0) => r.applications.decide('application:distinct-from-account', 'approved', 'Verified synthetic relationship', write(rev))],
  ['visibility', draftFixture, student, (r, rev = 0) => r.forum.setVisibility('fixture:post:public', 'PRIVATE', write(rev))],
];

describe('Mutation integrity matrix: BU-032/026, Q06/Q07', () => {
  for (const [name, fixture, principal, mutate] of mutations) {
    it(`${name}: authorized commit persists and invalidates exactly once`, async () => {
      const h = setup(fixture(), principal); const event = vi.fn(); h.repositories.subscribe(event);
      expect((await mutate(h.repositories)).ok).toBe(true); expect(h.persisted().revision).toBe(1); expect(event).toHaveBeenCalledTimes(1);
    });
    it.each([null, { userId: principal.userId, role: principal.role === 'admin' ? 'teacher' : 'admin' },
      { userId: 'missing-principal', role: principal.role }] as (Principal | null)[])(`${name}: unauthorized/forged principal %j`, async (p) => {
      const h = setup(fixture(), p); const before = h.persisted(); const event = vi.fn(); h.repositories.subscribe(event);
      expect((await mutate(h.repositories)).ok).toBe(false); expect(h.persisted()).toEqual(before); expect(event).not.toHaveBeenCalled();
    });
    it(`${name}: stale revision rejects without successful invalidation`, async () => {
      const h = setup(fixture(), principal); const next = h.persisted(); next.revision = 1; h.external(next);
      const event = vi.fn(); h.repositories.subscribe(event);
      expect(await mutate(h.repositories)).toMatchObject({ ok: false, error: { code: 'conflict' } });
      expect(h.persisted()).toEqual(next); expect(event).not.toHaveBeenCalled();
    });
    it(`${name}: injected persistence failure preserves every coupled and unrelated record`, async () => {
      const h = setup(fixture(), principal); const before = h.persisted(); h.memory.failWrite = true;
      const event = vi.fn(); h.repositories.subscribe(event);
      expect(await mutate(h.repositories)).toMatchObject({ ok: false, error: { code: 'storage-write-failed' } });
      expect(h.persisted()).toEqual(before); expect(event).not.toHaveBeenCalled();
    });
    it(`${name}: concurrent duplicate requests cannot produce a second snapshot commit`, async () => {
      const h = setup(fixture(), principal); const event = vi.fn(); h.repositories.subscribe(event);
      const results = await Promise.all([mutate(h.repositories), mutate(h.repositories)]);
      expect(results.filter((r) => r.ok)).toHaveLength(1); expect(h.persisted().revision).toBe(1); expect(event).toHaveBeenCalledTimes(1);
    });
  }
});
describe('Admin account status rules and revision metadata', () => {
  it.each(['student', 'teacher'] as const)('denies a valid %s principal all Admin workflows', async (role) => {
    const h = setup(applicationFixture(), { userId: `fixture:${role}:b`, role });
    for (const result of [await h.repositories.users.managed(), await h.repositories.users.setStatus(student.userId, 'blocked', write()),
      await h.repositories.applications.pendingReview(), await h.repositories.applications.decide(h.fixture.applications[0].id, 'approved', '', write())])
      expect(result).toMatchObject({ ok: false, error: { code: 'forbidden' } });
    expect(h.persisted()).toEqual(h.fixture);
  });
  it.each(['fixture:student:a', 'fixture:teacher:a'])('blocks/restores %s without changing other fields or records', async (target) => {
    const h = setup(); const before = h.persisted(); const original = before.users.find((u) => u.id === target)!;
    const read = value(await h.reads.users.managed());
    expect(read.revision).toBe(0); expect(read.data.find((u) => u.id === target)?.status).toBe('active');
    const first = value(await h.repositories.users.setStatus(target, 'blocked', write(read.revision)));
    expect(first.value).toMatchObject({ ...original, status: 'blocked' });
    value(await h.repositories.users.setStatus(target, 'active', write(first.revision)));
    const after = h.persisted(); after.revision = before.revision; expect(after).toEqual(before);
  });
  it.each(['pending', 'muted', 'unknown'] as const)('does not silently restore a %s account', async (status) => {
    const f = createRepositoryFixture(); f.users[0].status = status; const h = setup(f);
    expect(await h.repositories.users.setStatus(f.users[0].id, 'active', write())).toMatchObject({ ok: false, error: { code: 'unsupported' } });
    expect(h.persisted()).toEqual(f);
  });
  it('protects the last Admin and defers other Admin/self changes', async () => {
    const h = setup(); expect(await h.repositories.users.setStatus(admin.userId, 'blocked', write())).toMatchObject({ ok: false, error: { code: 'forbidden' } });
    const f = createRepositoryFixture(); f.users.push({ ...f.users[4], id: 'second-admin' }); const other = setup(f);
    expect(await other.repositories.users.setStatus(admin.userId, 'blocked', write())).toMatchObject({ ok: false, error: { code: 'unsupported' } });
    expect(other.persisted()).toEqual(f);
  });
  it('rejects deleted targets without seed hydration, and invalid status values', async () => {
    const h = setup(); const f = h.persisted(); f.users.splice(3, 1); f.grading = f.grading.filter((g) => g.ownerId !== 'fixture:teacher:b'); h.external(f);
    expect(await h.repositories.users.setStatus('fixture:teacher:b', 'active', write())).toMatchObject({ ok: false, error: { code: 'not-found' } });
    expect(await h.repositories.users.setStatus('fixture:student:a', 'pending' as 'active', write())).toMatchObject({ ok: false, error: { code: 'validation' } });
    expect(h.persisted()).toEqual(f);
  });
  it('no-op repetition emits nothing; operation IDs cannot bind to a different target or principal', async () => {
    const h = setup(); const event = vi.fn(); h.repositories.subscribe(event);
    value(await h.repositories.users.setStatus('fixture:student:a', 'blocked', write()));
    expect(value(await h.repositories.users.setStatus('fixture:student:a', 'blocked', write(1, 'mutation:0'))).revision).toBe(1);
    expect(await h.repositories.users.setStatus('fixture:student:b', 'blocked', write(1, 'mutation:0'))).toMatchObject({ ok: false, error: { code: 'conflict' } });
    expect(event).toHaveBeenCalledTimes(1);
    const f = h.persisted(); f.users.push({ ...f.users[4], id: 'second-admin' }); h.external(f); h.switchTo({ ...admin, userId: 'second-admin' });
    expect(await h.repositories.users.setStatus('fixture:student:a', 'blocked', write(1, 'mutation:0'))).toMatchObject({ ok: false, error: { code: 'conflict' } });
  });
  it('revalidates blocked account access after a committed status change', async () => {
    const h = setup(); value(await h.repositories.users.setStatus(student.userId, 'blocked', write())); h.switchTo(student);
    expect(await h.repositories.users.me()).toMatchObject({ ok: false, error: { code: 'forbidden' } });
    expect(await h.repositories.learning.plan()).toMatchObject({ ok: false, error: { code: 'forbidden' } });
  });
});
describe('Application review and explicitly linked coupled approval', () => {
  it('does not use equal IDs or matching email to override the explicit owner relationship', async () => {
    const f = applicationFixture(); f.applications[0].id = student.userId; f.users[0].email = f.applications[0].email;
    const h = setup(f); value(await h.repositories.applications.decide(student.userId, 'approved', '', write()));
    expect(h.persisted().users[0]).toEqual(f.users[0]); expect(h.persisted().users[2].status).toBe('active');
  });
  it('rejects a conflicting notification identity rather than overwriting or duplicating it', async () => {
    const f = applicationFixture(); f.notifications.push({ id: `application-approved:${f.applications[0].id}`, recipientId: student.userId, content: 'Existing unrelated notification', createdAt: 1, readBy: [] });
    const h = setup(f); expect(await h.repositories.applications.decide(f.applications[0].id, 'approved', '', write())).toMatchObject({ ok: false, error: { code: 'invalid-state' } }); expect(h.persisted()).toEqual(f);
  });
  it('projects only review fields and commits differing application/account IDs with decision metadata and one mock notification', async () => {
    const h = setup(applicationFixture()); const before = h.persisted(); const review = value(await h.reads.applications.pendingReview());
    expect(JSON.stringify(review)).not.toContain('PRIVATE PROOF'); expect(review.data[0].evidence).toBeUndefined();
    const commit = value(await h.repositories.applications.decide(review.data[0].id, 'approved', 'Checked', write(review.revision)));
    expect(commit.value.ownerId).toBe(before.users[2].id); expect(commit.value.id).not.toBe(commit.value.ownerId);
    expect(commit.value).toMatchObject({ status: 'approved', decidedBy: admin.userId, decisionReason: 'Checked' }); expect(commit.value.decidedAt).toBeGreaterThan(1);
    const after = h.persisted(); expect(after.users[2]).toEqual({ ...before.users[2], status: 'active' }); expect(after.applications[0].evidence).toBe(before.applications[0].evidence);
    expect(after.users.filter((u) => u.id !== before.users[2].id)).toEqual(before.users.filter((u) => u.id !== before.users[2].id));
    expect(after.forumPosts).toEqual(before.forumPosts); expect(after.notifications).toHaveLength(before.notifications.length + 1);
    expect(after.notifications.at(-1)).toMatchObject({ recipientId: before.users[2].id, relatedEntityId: before.applications[0].id });
    expect(after.notifications.at(-1)?.content).toContain('Email delivery is unavailable');
    expect(await h.repositories.applications.decide(commit.value.id, 'approved', 'Checked', write(commit.revision))).toMatchObject({ ok: false, error: { code: 'invalid-state' } });
    expect(h.persisted().notifications).toHaveLength(after.notifications.length);
    expect(value(await h.repositories.applications.pendingReview())).toEqual([]);
  });
  it.each(['missing', 'email-only', 'ambiguous', 'wrong-role', 'wrong-status'] as const)('preserves unresolved %s identity mapping', async (kind) => {
    const f = applicationFixture();
    if (kind === 'missing' || kind === 'email-only') { f.applications[0].ownerId = 'unresolved'; f.users[2].email = f.applications[0].email; }
    if (kind === 'ambiguous') f.applications.push({ ...f.applications[0], id: 'other-pending' });
    if (kind === 'wrong-role') f.applications[0].ownerId = f.users[0].id;
    if (kind === 'wrong-status') f.users[2].status = 'active';
    const h = setup(f); const event = vi.fn(); h.repositories.subscribe(event);
    expect((await h.repositories.applications.decide(f.applications[0].id, 'approved', 'Checked', write())).ok).toBe(false);
    expect(h.persisted()).toEqual(f); expect(event).not.toHaveBeenCalled();
  });
  it.each(['approved', 'rejected', 'unknown'] as const)('rejects %s application state', async (status) => {
    const f = applicationFixture(); f.applications[0].status = status; const h = setup(f);
    expect(await h.repositories.applications.decide(f.applications[0].id, 'approved', '', write())).toMatchObject({ ok: false, error: { code: 'invalid-state' } }); expect(h.persisted()).toEqual(f);
  });
  it('requires rejection reason and preserves pending account while saving rejection', async () => {
    const h = setup(applicationFixture()); const id = h.fixture.applications[0].id;
    expect(await h.repositories.applications.decide(id, 'rejected', ' ', write())).toMatchObject({ ok: false, error: { code: 'validation' } });
    expect(await h.repositories.applications.decide(id, 'rejected', 'Retain my reason', write())).toMatchObject({ ok: true });
    expect(h.persisted().applications[0]).toMatchObject({status:'rejected',decisionReason:'Retain my reason'}); expect(h.persisted().users).toEqual(h.fixture.users); expect(h.persisted().notifications.filter(n=>n.relatedEntityId===id)).toHaveLength(1);
  });
  it('rejects unknown targets and invalid decisions', async () => {
    const h = setup(applicationFixture()); expect(await h.repositories.applications.decide('unknown', 'approved', '', write())).toMatchObject({ ok: false, error: { code: 'not-found' } });
    expect(await h.repositories.applications.decide(h.fixture.applications[0].id, 'other' as 'approved', '', write())).toMatchObject({ ok: false, error: { code: 'validation' } });
  });
});
describe('Draft linked visibility: published changes remain deferred', () => {
  it.each([{ userId: 'fixture:teacher:a', role: 'teacher' }, admin] as Principal[])('denies visibility mutation to valid non-Student %j', async (principal) => {
    const h = setup(draftFixture(), principal); expect(await h.repositories.forum.setVisibility(h.fixture.forumPosts[0].id, 'PRIVATE', write())).toMatchObject({ ok: false, error: { code: 'forbidden' } }); expect(h.persisted()).toEqual(h.fixture);
  });
  it('defers muted account writes and graded linked drafts without changing historical data', async () => {
    const f = draftFixture(); f.users[0].status = 'muted'; const h = setup(f, student);
    expect(await h.repositories.forum.setVisibility(f.forumPosts[0].id, 'PRIVATE', write())).toMatchObject({ ok: false, error: { code: 'unsupported' } }); expect(h.persisted()).toEqual(f);
    f.users[0].status = 'active'; f.submissions[0].status = 'graded'; h.external(f);
    expect(await h.repositories.forum.setVisibility(f.forumPosts[0].id, 'PRIVATE', write())).toMatchObject({ ok: false, error: { code: 'unsupported' } }); expect(h.persisted()).toEqual(f);
  });
  it.each(['PUBLIC', 'PRIVATE'] as const)('selects %s consistently, preserving content and metadata', async (visibility) => {
    const h = setup(draftFixture(), student); const before = h.persisted();
    value(await h.repositories.forum.setVisibility(before.forumPosts[0].id, visibility, write()));
    const after = h.persisted(); expect(after.forumPosts[0]).toEqual({ ...before.forumPosts[0], visibility });
    expect(after.submissions[0]).toEqual({ ...before.submissions[0], visibility });
    expect(after.forumPosts.slice(1)).toEqual(before.forumPosts.slice(1)); expect(after.submissions.slice(1)).toEqual(before.submissions.slice(1));
  });
  it.each(['missing-target', 'wrong-owner', 'reverse-mismatch', 'duplicate-link', 'different-visibility'] as const)('rejects %s without repair', async (kind) => {
    const f = draftFixture();
    if (kind === 'missing-target') f.forumPosts[0].submissionId = 'missing';
    if (kind === 'wrong-owner') { f.submissions[0].ownerId = f.users[1].id; f.submissions[0].studentId = f.users[1].id; }
    if (kind === 'reverse-mismatch') f.submissions[0].relatedForumPostId = f.forumPosts[1].id;
    if (kind === 'duplicate-link') f.forumPosts[1].submissionId = f.submissions[0].id;
    if (kind === 'different-visibility') f.submissions[0].visibility = 'PRIVATE';
    const h = setup(f, student); expect((await h.repositories.forum.setVisibility(f.forumPosts[0].id, 'PRIVATE', write())).ok).toBe(false); expect(h.persisted()).toEqual(f);
  });
  it('does not create a submission for an unlinked draft', async () => {
    const f = draftFixture(); delete f.forumPosts[0].submissionId; delete f.submissions[0].relatedForumPostId;
    const h = setup(f, student); value(await h.repositories.forum.setVisibility(f.forumPosts[0].id, 'PRIVATE', write())); expect(h.persisted().submissions).toEqual(f.submissions);
  });
  it('rejects invalid enum, unknown and foreign post targets', async () => {
    const h = setup(draftFixture(), student);
    expect(await h.repositories.forum.setVisibility(h.fixture.forumPosts[0].id, 'INVALID' as 'PUBLIC', write())).toMatchObject({ ok: false, error: { code: 'validation' } });
    for (const target of ['unknown', h.fixture.forumPosts[2].id]) expect(await h.repositories.forum.setVisibility(target, 'PUBLIC', write())).toMatchObject({ ok: false, error: { code: 'not-found' } });
  });
  it('preserves published and historical grading policy; no visibility permission is inferred from read access', async () => {
    const h = setup(createRepositoryFixture(), student);
    expect(await h.repositories.forum.setVisibility('fixture:post:public', 'PRIVATE', write())).toMatchObject({ ok: false, error: { code: 'unsupported' } });
    h.switchTo({ userId: 'fixture:teacher:a', role: 'teacher' }); expect(value(await h.repositories.grading.mine())).toHaveLength(1);
    expect(await h.repositories.forum.setVisibility('fixture:post:public', 'PUBLIC', write())).toMatchObject({ ok: false, error: { code: 'forbidden' } });
    h.switchTo(admin); expect(await h.repositories.forum.get('fixture:post:private')).toMatchObject({ ok: false, error: { code: 'not-found' } });
    expect(await h.repositories.forum.get('fixture:post:teacher')).toMatchObject({ ok: false, error: { code: 'not-found' } });
  });
});
describe('Committed response lifecycle', () => {
  it('reports committed-obsolete after persistence, with no former-account projection or false rollback', async () => {
    const h = repositoryHarness(); let principal: Principal = admin; const committed = deferred<void>(); const release = deferred<void>();
    const r = createMockRepositories({ enableMutationWorkflows: true, resolvePrincipal: () => principal, storage: { ...h.storage, compareAndSwap: async (...args) => {
      const result = await h.storage.compareAndSwap(...args); committed.resolve(); await release.promise; return result;
    } } });
    const response = r.users.setStatus(student.userId, 'blocked', write()); await committed.promise; principal = student; release.resolve();
    const result = await response; expect(result).toMatchObject({ ok: false, error: { code: 'committed-obsolete' } });
    expect(JSON.stringify(result)).not.toContain('Synthetic learner'); expect(h.persisted().users[0].status).toBe('blocked');
  });
  it('distinguishes rejected persistence from a completed obsolete commit', async () => {
    const h = repositoryHarness(); const r = createMockRepositories({ enableMutationWorkflows: true, resolvePrincipal: () => admin, storage: { ...h.storage,
      compareAndSwap: async () => failure('storage-write-failed', 'Synthetic failure') } });
    expect(await r.users.setStatus(student.userId, 'blocked', write())).toMatchObject({ ok: false, error: { code: 'storage-write-failed' } }); expect(h.persisted().revision).toBe(0);
  });
});
