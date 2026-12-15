import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../../contexts/AuthContext';
import { RepositoryIntegrationProvider } from '../../contexts/RepositoryIntegrationContext';
import { createMockRepositoryAccess, type RepositoryAccessFactory } from '../../services/repositories/revisionAccess';
import { createRepositoryFixture } from '../../services/repositories/mockFixtures';
import { repositoryHarness } from '../../test/repositoryHarness';
import type { Principal } from '../../services/domain/contracts';
import { WorkspacePage } from '../WorkspacePages';
vi.mock('../../components/layout/NotificationMenu',()=>({NotificationMenu:()=>null}));

function fixture() {
  const f = createRepositoryFixture(); f.attempts = [];
  f.questionBank = [{ id: 'reading-one', title: 'Library reading', skill: 'Reading', status: 'Published', questionCount: 2,
    sections: [{ id: 'section', title: 'A library', content: 'The library opens at nine and closes at six.', groups: [{ id: 'group', type: 'Short Answer', startQuestionNumber: 1, questions: [
      { id: '__proto__', number: 1, prompt: 'When does the library open?', answerKey: 'nine', explanation: 'Read the first phrase.' },
      { id: 'constructor', number: 2, prompt: 'When does it close?', answerKey: 'six', acceptedAnswers: ['6'] },
    ] }] }] }];
  return f;
}
function setup() {
  const h = repositoryHarness(fixture());
  let p: Principal | null = { userId: h.fixture.users[0].id, role: 'student' };
  const factory: RepositoryAccessFactory = resolvePrincipal => createMockRepositoryAccess({ storage: h.storage, resolvePrincipal, enableAttemptWorkflows: true });
  const access = factory(() => p);
  const open = (url = '/workspace/student/mocks', user = h.fixture.users[0]) => render(<AuthContext.Provider value={{ user, role: user.role,
    isAuthenticated: true, login: async () => ({ ok: false, reason: 'unavailable' }), logout: vi.fn() }}>
    <RepositoryIntegrationProvider createAccess={factory}><MemoryRouter initialEntries={[url]}><WorkspacePage role="student"/></MemoryRouter></RepositoryIntegrationProvider>
  </AuthContext.Provider>);
  return { ...h, access, open, switchTo: (v: Principal | null) => { p = v; } };
}
const write = (expectedRevision: number, operationId: string) => ({ expectedRevision, operationId });

describe('untimed Reading practice (scoped provider, PG-011/012/013)', () => {
  it('creates one attempt and resumes it from the same revision-aware repository', async () => {
    const h = setup(); const r = h.access.repositories.attempts;
    expect(await h.access.reads.attempts.catalog()).toMatchObject({ ok: true, value: { revision: 0, data: { sets: [{ id: 'reading-one' }], attempts: [] } } });
    const first = await r.start('reading-one', write(0, 'start-one'));
    expect(first).toMatchObject({ ok: true, value: { revision: 1, value: { id: 'practice:start-one', status: 'in_progress' } } });
    const same = await r.start('reading-one', write(1, 'another-click'));
    expect(same).toEqual(first); expect(h.persisted().attempts).toHaveLength(1);
    const session = await h.access.reads.attempts.session('practice:start-one');
    expect(session).toMatchObject({ ok: true, value: { revision: 1, data: { title: 'Library reading' } } });
    expect(JSON.stringify(session)).not.toMatch(/answerKey|acceptedAnswers|explanation/);
  });
  it('denies another learner or a teacher access to an attempt', async () => {
    const h = setup(); const r = h.access.repositories.attempts;
    expect((await r.start('reading-one', write(0, 'owner-a'))).ok).toBe(true);
    h.switchTo({ userId: h.fixture.users[1].id, role: 'student' });
    expect(await r.session('practice:owner-a')).toMatchObject({ ok: false, error: { code: 'not-found' } });
    expect(await r.catalog()).toMatchObject({ ok: true, value: { attempts: [] } });
    h.switchTo({ userId: h.fixture.users[2].id, role: 'teacher' });
    expect((await r.start('reading-one', write(1, 'teacher'))).ok).toBe(false);
    expect(h.persisted().attempts).toHaveLength(1);
  });
  it('does not list or start an incomplete or unsupported question set', async () => {
    const h = setup(); const f = h.persisted(); delete f.questionBank[0].sections![0].content; h.external(f);
    expect(await h.access.repositories.attempts.catalog()).toMatchObject({ ok: true, value: { sets: [] } });
    expect((await h.access.repositories.attempts.start('reading-one', write(0, 'bad'))).ok).toBe(false);
    expect(h.memory.writes).toBe(0);
  });
  it('renders, saves, remounts, warns about unanswered questions and submits once', async () => {
    const h = setup(); const page = h.open();
    fireEvent.click(await screen.findByRole('button', { name: 'Start' }));
    await screen.findByText('The library opens at nine and closes at six.');
    fireEvent.change(screen.getByRole('textbox', { name: 'Answer 1' }), { target: { value: 'nine' } });
    fireEvent.click(screen.getByRole('button', { name: 'Options' }));
    fireEvent.click(screen.getByRole('button', { name: /Go to submission page/ }));
    expect(screen.queryByRole('button',{name:'Save answers'})).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Back to practice' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm and leave' }));
    await waitFor(() => expect(h.persisted().attempts[0]?.answers[0]?.value).toBe('nine'));
    await screen.findByRole('button',{name:'Continue'});
    const id = h.persisted().attempts[0].id; page.unmount();
    h.open('/workspace/student/mocks?attempt=' + encodeURIComponent(id));
    expect(await screen.findByRole('textbox', { name: 'Answer 1' })).toHaveValue('nine');
    fireEvent.click(screen.getByRole('button', { name: 'Options' }));
    fireEvent.click(screen.getByRole('button', { name: /Go to submission page/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Submit practice' }));
    expect(screen.getByText('1 unanswered question. You cannot edit this attempt after submission.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm submission' }));
    expect(await screen.findByRole('heading', { name: /Practice result:/ })).toBeInTheDocument();
    expect(screen.getByLabelText('Correct: 1')).toBeInTheDocument();
    expect(h.persisted().practiceHistory.filter(x => x.id === 'attempt-result:' + id)).toHaveLength(1);
    expect(h.persisted().attempts[0].status).toBe('completed');
  });
  it('retains unsaved input and does not falsely claim a successful save', async () => {
    const h = setup(); const r = await h.access.repositories.attempts.start('reading-one', write(0, 'failed-save'));
    expect(r.ok).toBe(true); h.open('/workspace/student/mocks?attempt=practice%3Afailed-save');
    const input = await screen.findByRole('textbox', { name: 'Answer 1' });
    fireEvent.change(input, { target: { value: 'keep my answer' } }); h.memory.failWrite = true;
    fireEvent.click(screen.getByRole('button', { name: 'Options' }));
    fireEvent.click(screen.getByRole('button', { name: /Go to submission page/ }));
    expect(screen.queryByRole('button',{name:'Save answers'})).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Back to practice' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm and leave' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be saved');
    expect(screen.getByRole('textbox', { name: 'Answer 1' })).toHaveValue('keep my answer');
    expect(screen.queryByText('Your changes have been saved.')).not.toBeInTheDocument();
    expect(h.persisted().attempts[0].answers).toEqual([]);
  });
  it('renders a neutral unavailable state for a foreign attempt URL', async () => {
    const h = setup(); await h.access.repositories.attempts.start('reading-one', write(0, 'foreign'));
    h.open('/workspace/student/mocks?attempt=practice%3Aforeign', h.fixture.users[1]);
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByText('The library opens at nine and closes at six.')).not.toBeInTheDocument();
  });
});
