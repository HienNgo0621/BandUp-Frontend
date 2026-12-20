import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { failure, type Result } from '../../domain/contracts';
import { createSnapshotPersistence, SNAPSHOT_KEYS } from '../../storage/snapshotPersistence';
import { createRepositoryFixture } from '../mockFixtures';
import { createMockRepositoryAccess } from '../revisionAccess';

function value<T>(r: Result<T>): T { expect(r.ok).toBe(true); if (!r.ok) throw Error(r.error.code); return r.value; }
function setup() {
  const fixture = createRepositoryFixture(); const data = new Map<string, string>([[SNAPSHOT_KEYS.canonical, JSON.stringify(fixture)]]);
  const memory = { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, raw: string) => { data.set(key, raw); }, removeItem: (key: string) => { data.delete(key); } };
  const storage = createSnapshotPersistence({ storage: () => memory, digest: async (raw) => createHash('sha256').update(raw).digest('hex') });
  const access = createMockRepositoryAccess({ storage, resolvePrincipal: () => ({ userId: fixture.users[0].id, role: 'student' }) });
  return { fixture, data, storage, access };
}
const write = (expectedRevision: number) => ({ expectedRevision, operationId: 'revision-regression' });
describe('snapshot-associated read revision - BU-026, NFR-21/25, Q17', () => {
  it('returns the projection and revision from one read, without another revision lookup', async () => {
    const { fixture, storage } = setup(); let calls = 0;
    const access = createMockRepositoryAccess({ storage: { ...storage, read: async () => {
      calls++; const snapshot = structuredClone(fixture); snapshot.revision = calls; snapshot.notes[0].heading = `Revision ${calls}`;
      return { ok: true, value: snapshot };
    } }, resolvePrincipal: () => ({ userId: fixture.users[0].id, role: 'student' }) });
    expect(value(await access.reads.learning.notes())).toMatchObject({ revision: 1, data: [{ heading: 'Revision 1' }] });
    expect(calls).toBe(1);
  });
  it('keeps captures independent for parallel reads', async () => {
    const { fixture, storage } = setup(); let calls = 0;
    const access = createMockRepositoryAccess({ storage: { ...storage, read: async () => {
      const n = ++calls; return { ok: true, value: { ...fixture, revision: n } };
    } }, resolvePrincipal: () => ({ userId: fixture.users[0].id, role: 'student' }) });
    const reads = await Promise.all([access.reads.learning.notes(), access.reads.learning.plan()]);
    expect(reads.every((r) => r.ok)).toBe(true);
    expect(reads.map((r) => r.ok ? r.value.revision : undefined)).toEqual([1, 2]);
  });
  it('supports sequential mutations using returned metadata, no-op and stale-edit rejection', async () => {
    const { access } = setup(); const first = value(await access.reads.learning.plan());
    const one = value(await access.repositories.learning.setTaskDone('fixture:task:a', true, write(first.revision)));
    expect(one.revision).toBe(first.revision + 1);
    const noop = value(await access.repositories.learning.setTaskDone('fixture:task:a', true, write(one.revision)));
    expect(noop.revision).toBe(one.revision);
    const two = value(await access.repositories.learning.setTaskDone('fixture:task:a', false, write(noop.revision)));
    expect(two.revision).toBe(one.revision + 1);
    expect(await access.repositories.learning.setTaskDone('fixture:task:a', true, write(first.revision))).toMatchObject({ ok: false, error: { code: 'conflict' } });
  });
  it('failed writes preserve revision and do not invalidate', async () => {
    const { fixture, storage } = setup(); const listener = vi.fn(); storage.subscribe(listener);
    const access = createMockRepositoryAccess({ storage: { ...storage, compareAndSwap: async () => failure('storage-write-failed', 'Failed') }, resolvePrincipal: () => ({ userId: fixture.users[0].id, role: 'student' }) });
    const before = value(await access.reads.learning.plan());
    expect((await access.repositories.learning.setTaskDone('fixture:task:a', true, write(before.revision))).ok).toBe(false);
    expect(value(await access.reads.learning.plan())).toEqual(before); expect(listener).not.toHaveBeenCalled();
  });
  it.each(['invalid', 'future', 'v1', 'absent'] as const)('does not activate or invent revision for %s storage', async (kind) => {
    const { fixture, data, access } = setup();
    if (kind === 'invalid') data.set(SNAPSHOT_KEYS.canonical, '{bad');
    if (kind === 'future') data.set(SNAPSHOT_KEYS.canonical, '{"schemaVersion":50}');
    if (kind === 'v1') data.set(SNAPSHOT_KEYS.canonical, JSON.stringify({ ...fixture, schemaVersion: 1 }));
    if (kind === 'absent') data.clear();
    const before = [...data]; expect((await access.reads.learning.plan()).ok).toBe(false); expect([...data]).toEqual(before);
  });
  it('retains repository privacy and provides no raw snapshot or recovery access', async () => {
    const { access } = setup(); const notes = value(await access.reads.learning.notes());
    expect(notes.data.map((n) => n.ownerId)).toEqual(['fixture:student:a']);
    expect(access).not.toHaveProperty('storage'); expect(JSON.stringify(notes)).not.toMatch(/migrationReview|legacy|password/);
  });
  it.each(['fixture:task:b', 'unknown', ''])('rejects foreign/unknown/invalid task identifier %j with no persisted change', async (taskId) => {
    const { access, data } = setup(); const read = value(await access.reads.learning.plan()); const original = [...data];
    expect(await access.repositories.learning.setTaskDone(taskId, true, write(read.revision))).toMatchObject({ ok: false,
      error: { code: taskId ? 'not-found' : 'validation' } });
    expect([...data]).toEqual(original);
  });
  it('preserves own historical grading without inventing current private-submission access', async () => {
    const { fixture, storage, data } = setup(); fixture.submissions[0].visibility = 'ONLY_ME';
    data.set(SNAPSHOT_KEYS.canonical, JSON.stringify(fixture));
    let current = fixture.users[2]; const access = createMockRepositoryAccess({ storage, resolvePrincipal: () => ({ userId: current.id, role: current.role }) });
    expect(value(await access.reads.grading.mine()).data.map((g) => g.teacherId)).toEqual([current.id]);
    expect(await access.reads.grading.forSubmission('fixture:submission:a')).toMatchObject({ ok: false, error: { code: 'not-found' } });
    current = fixture.users[3]; expect(value(await access.reads.grading.mine()).data.map((g) => g.teacherId)).toEqual([current.id]);
    current = fixture.users[0]; expect(value(await access.reads.grading.forSubmission('fixture:submission:a')).data).toHaveLength(2);
    current = fixture.users[1]; expect((await access.reads.grading.forSubmission('fixture:submission:a')).ok).toBe(false);
  });
  it('notification marks use their associated read revision and preserve recipient/read-state isolation', async () => {
    const { access, fixture, storage } = setup(); const read = value(await access.reads.notifications.mine());
    expect((await access.repositories.notifications.markRead('fixture:notification:b', write(read.revision))).ok).toBe(false);
    const marked = value(await access.repositories.notifications.markRead('fixture:notification:students', write(read.revision)));
    expect(marked.revision).toBe(read.revision + 1);
    const b = createMockRepositoryAccess({ storage, resolvePrincipal: () => ({ userId: fixture.users[1].id, role: 'student' }) });
    expect(value(await b.reads.notifications.mine()).data.every((n) => n.readBy.length === 0)).toBe(true);
    expect(value(await access.reads.notifications.mine()).data.find((n) => n.id === 'fixture:notification:students')?.readBy).toEqual([fixture.users[0].id]);
  });
  it.each(['missing-submission', 'fixture:grade:a', ''])('rejects a missing or wrong-kind grading target %j', async (id) => {
    const { fixture, storage, data } = setup(); const before = [...data];
    const access = createMockRepositoryAccess({ storage, resolvePrincipal: () => ({ userId: fixture.users[2].id, role: 'teacher' }) });
    expect(await access.reads.grading.forSubmission(id)).toMatchObject({ ok: false, error: { code: id ? 'not-found' : 'validation' } });
    expect([...data]).toEqual(before);
  });
});
