import { describe, expect, it } from 'vitest';
import { createMockRepositoryAccess } from '../revisionAccess';
import { createRepositoryFixture } from '../mockFixtures';
import { repositoryHarness } from '../../../test/repositoryHarness';
import type { ExamAnswer } from '../../../types/exam';
import type { Principal } from '../../domain/contracts';

const A = 'fixture:attempt:a', B = 'fixture:attempt:b', Q = 'fixture:question';
const write = (expectedRevision = 0, operationId = 'operation:' + expectedRevision) => ({ expectedRevision, operationId });
const answer = (value: string | string[], questionId = Q, updatedAt = 10): ExamAnswer => ({ questionId, value, updatedAt });
function setup(change?: (f: ReturnType<typeof createRepositoryFixture>) => void) {
  const f = createRepositoryFixture(); change?.(f);
  const h = repositoryHarness(f);
  let principal: Principal | null = { userId: 'fixture:student:a', role: 'student' };
  const create = () => createMockRepositoryAccess({ storage: h.storage, resolvePrincipal: () => principal, enableAttemptWorkflows: true });
  const access = create();
  return { ...h, access, repo: access.repositories.attempts, create, switchTo: (p: Principal | null) => { principal = p; } };
}
describe('objective attempt persistence (isolated mock; FR-19/21/40, Q08/Q09)', () => {
  it('reads the owned attempt and revision from one snapshot', async () => {
    const h = setup(); expect(await h.access.reads.attempts.get(A)).toMatchObject({ ok: true, value: { revision: 0, data: { id: A } } });
    expect(await h.access.reads.attempts.get(B)).toMatchObject({ ok: false, error: { code: 'not-found' } });
  });
  it('saves the answer and resumes after recreating the provider', async () => {
    const h = setup(); expect(await h.repo.saveAnswers(A, [answer('synthetic answer')], write())).toMatchObject({ ok: true, value: { revision: 1 } });
    expect(await h.create().repositories.attempts.get(A)).toMatchObject({ ok: true, value: { answers: [answer('synthetic answer')] } });
    expect(h.persisted().attempts[1].answers).toEqual([]);
  });
  it('merges patches without deleting other saved questions; supports opaque IDs', async () => {
    const h = setup(f => { const set = f.questionBank[0]; set.questionCount = 2; set.sections![0].groups[0].questions.push({ id: '__proto__', number: 2, prompt: 'Second', answerKey: 'B' }); });
    expect((await h.repo.saveAnswers(A, [answer('first')], write())).ok).toBe(true);
    expect((await h.repo.saveAnswers(A, [answer('B', '__proto__')], write(1))).ok).toBe(true);
    expect(h.persisted().attempts[0].answers).toEqual([answer('first'), answer('B', '__proto__')]);
  });
  it.each([B, 'missing'])('rejects a foreign or missing attempt %s', async id => {
    const h = setup(); expect(await h.repo.saveAnswers(id, [answer('x')], write())).toMatchObject({ ok: false, error: { code: 'not-found' } });
    expect(await h.repo.submit(id, write())).toMatchObject({ ok: false, error: { code: 'not-found' } }); expect(h.memory.writes).toBe(0);
  });
  it('rejects a teacher and a guest', async () => {
    const h = setup(); h.switchTo({ userId: 'fixture:teacher:a', role: 'teacher' }); expect((await h.repo.saveAnswers(A, [answer('x')], write())).ok).toBe(false);
    h.switchTo(null); expect((await h.repo.submit(A, write())).ok).toBe(false); expect(h.memory.writes).toBe(0);
  });
  it.each([{ patch: [answer('x', 'foreign-question')] }, { patch: [answer('x'), answer('y')] }, { patch: [{ ...answer('x'), ownerId: 'forged' }] }])('rejects malformed or duplicate answer patch %#', async ({ patch }) => {
    const h = setup(); expect((await h.repo.saveAnswers(A, patch as ExamAnswer[], write())).ok).toBe(false); expect(h.memory.writes).toBe(0);
  });
  it('preserves committed answers on stale edit and write failure', async () => {
    const h = setup(); expect((await h.repo.saveAnswers(A, [answer('first')], write())).ok).toBe(true); const before = h.persisted();
    expect(await h.repo.saveAnswers(A, [answer('stale')], write())).toMatchObject({ ok: false, error: { code: 'conflict' } });
    h.memory.failWrite = true; expect((await h.repo.saveAnswers(A, [answer('new', Q, 11)], write(1))).ok).toBe(false); expect(h.persisted()).toEqual(before);
  });
  it('submits and records a single raw result, then replays without another write', async () => {
    const h = setup(); expect((await h.repo.saveAnswers(A, [answer('  SYNTHETIC ANSWER ')], write())).ok).toBe(true);
    const input = write(1, 'submit:one'); const r = await h.repo.submit(A, input);
    expect(r).toMatchObject({ ok: true, value: { revision: 2, value: { status: 'completed', stage: 'Completed', result: { score: 1, correct: 1, incorrect: 0, unanswered: 0 } } } });
    const persisted = h.persisted(), count = h.memory.writes;
    expect(persisted.practiceHistory.filter(x => x.id === 'attempt-result:' + A)).toHaveLength(1);
    expect(await h.create().repositories.attempts.submit(A, input)).toEqual(r); expect(h.memory.writes).toBe(count); expect(h.persisted()).toEqual(persisted);
    expect((await h.repo.saveAnswers(A, [answer('edit')], write(2))).ok).toBe(false);
  });
  it('records zero and unanswered without inventing a band', async () => {
    const h = setup(); const r = await h.repo.submit(A, write());
    expect(r).toMatchObject({ ok: true, value: { value: { result: { score: 0, correct: 0, incorrect: 0, unanswered: 1 } } } });
    expect(h.persisted().attempts[0].result).not.toHaveProperty('band'); expect(h.persisted().practiceHistory[0].score).toBe(0);
  });
  it('does not finalize unsupported or incomplete scoring data', async () => {
    const h = setup(f => { delete f.questionBank[0].sections![0].groups[0].questions[0].answerKey; });
    const before = h.persisted(); expect(await h.repo.submit(A, write())).toMatchObject({ ok: false, error: { code: 'unsupported' } }); expect(h.persisted()).toEqual(before);
  });
  it('does not create a result/history after a failed submit', async () => {
    const h = setup(); const before = h.persisted(); h.memory.failWrite = true;
    expect((await h.repo.submit(A, write())).ok).toBe(false); expect(h.persisted()).toEqual(before);
  });
  it('rejects edits at a recorded zero remaining time', async () => {
    const h = setup(f => { f.attempts[0].remainingSeconds = 0; });
    expect((await h.repo.saveAnswers(A, [answer('x')], write())).ok).toBe(false); expect(h.memory.writes).toBe(0);
  });
  it('keeps the original opt-out behavior', async () => {
    const h = setup(); const old = createMockRepositoryAccess({ storage: h.storage, resolvePrincipal: () => ({ userId: 'fixture:student:a', role: 'student' }) });
    expect(await old.repositories.attempts.submit(A, write())).toMatchObject({ ok: false, error: { code: 'unsupported' } });
  });
});
