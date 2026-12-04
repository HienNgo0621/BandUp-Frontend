import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { createSnapshotPersistence } from '../services/storage/snapshotPersistence';
import { createMockRepositoryAccess } from '../services/repositories/revisionAccess';
import { createDevelopmentFixture, findDevUser, developmentShellData, sessionUser } from './developmentData';
import { containsCredentials, inspectSnapshot, serializeSnapshot } from '../services/storage/snapshotCodec';
import { readingSections } from '../services/repositories/practiceSession';
describe('isolated v2 development data', () => {
  it('starts with a valid credential-free v2 snapshot and a playable Reading activity', () => {
    const seed = createDevelopmentFixture(); expect(containsCredentials(seed)).toBe(false);
    const encoded = serializeSnapshot(seed); expect(encoded.ok).toBe(true);
    if (encoded.ok) expect(inspectSnapshot(encoded.value)).toMatchObject({ ok: true, value: { version: 2 } });
    expect(readingSections(seed.questionBank[0]).ok).toBe(true); expect(seed.attempts).toEqual([]);
  });
  it('initializes a separate development store and persists a Reading attempt through the existing repository', async () => {
    const map = new Map<string, string>();
    const keys = { canonical: 'dev', journal: 'dev:j', candidate: 'dev:c', sourceBackup: 'dev:b', provenance: 'dev:p' };
    const storage = createSnapshotPersistence({ keys, storage: () => ({ getItem: k => map.get(k) ?? null, setItem: (k, v) => { map.set(k, v); }, removeItem: k => { map.delete(k); } }), digest: async raw => createHash('sha256').update(raw).digest('hex') });
    const initialized = await storage.initialize(createDevelopmentFixture); expect(initialized).toMatchObject({ ok: true, value: { state: 'initialized', revision: 0 } });
    const factory = () => createMockRepositoryAccess({ storage, resolvePrincipal: () => ({ userId: 'fixture:student:a', role: 'student' }), enableAttemptWorkflows: true });
    const a = factory(); const result = await a.repositories.attempts.start('runtime:reading:garden', { expectedRevision: 0, operationId: 'runtime-test-start' });
    expect(result).toMatchObject({ ok: true, value: { revision: 1 } });
    if (!result.ok) throw new Error('Attempt did not start');
    expect(await factory().reads.attempts.session(result.value.value.id)).toMatchObject({ ok: true, value: { revision: 1, data: { title: 'A community garden' } } });
    expect(map.has('bandup_app_data_v1')).toBe(false); storage.dispose();
  });
  it('never restores a blocked, pending or mismatched mock session', () => {
    const s = createDevelopmentFixture(); const u = s.users[0]; const session = { userId: u.id, role: u.role, issuedAt: 1 };
    expect(sessionUser(s, session)?.id).toBe(u.id); expect(sessionUser(s, { ...session, role: 'teacher' })).toBeNull();
    u.status = 'blocked'; expect(sessionUser(s, session)).toBeNull(); u.status = 'pending'; expect(sessionUser(s, session)).toBeNull();
    expect(findDevUser(s, 's1')).toBeNull();
  });
  it('limits the compatibility projection to current-account and permitted public data', () => {
    const s = createDevelopmentFixture(); const a = s.users[0]; const b = s.users[1];
    const guest = developmentShellData(s, null); const first = developmentShellData(s, a); const second = developmentShellData(s, b);
    expect(guest.users).toEqual([]); expect(guest.notifications).toEqual([]);
    expect(guest.forumPosts.map(p => p.id)).toEqual(['fixture:post:public']);
    expect(first.forumPosts.some(p => p.id === 'fixture:post:private')).toBe(true);
    expect(second.forumPosts.some(p => p.id === 'fixture:post:private')).toBe(false);
    expect(first.notifications.some(n => n.recipientId === b.id)).toBe(false);
    expect(first.notes).toEqual([]); expect(first.legacy).toEqual({});
    expect(JSON.stringify(first)).not.toMatch(/answerKey|passwordHash|migrationReview/);
  });
});
