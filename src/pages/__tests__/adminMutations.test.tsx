import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../../contexts/AuthContext';
import { RepositoryIntegrationProvider } from '../../contexts/RepositoryIntegrationContext';
import { useRepositoryQuery } from '../../hooks/useRepositoryQuery';
import { createRepositoryFixture } from '../../services/repositories/mockFixtures';
import type { RepositoryAccessFactory, WorkspaceReads } from '../../services/repositories/revisionAccess';
import type { User } from '../../types/user';
import { deferred, repositoryHarness } from '../../test/repositoryHarness';
import { WorkspacePage } from '../WorkspacePages';

function fixture() {
  const f = createRepositoryFixture(); f.users[2].status = 'pending';
  f.users.push({ ...f.users[4], id: 'second-admin', name: 'Second synthetic Admin' });
  f.applications = [{ id: 'distinct-application', ownerId: f.users[2].id, first: 'Synthetic', last: 'Applicant', email: 'applicant@example.test',
    qualification: 'Synthetic qualification', status: 'pending', submittedAt: 1, evidence: 'PRIVATE EVIDENCE' }];
  return f;
}
function open(section = 'users', h = repositoryHarness(fixture()), factory: RepositoryAccessFactory = h.createAccess) {
  const tree = (user: User | null) => <AuthContext.Provider value={{ user, role: user?.role ?? 'guest', isAuthenticated: Boolean(user),
    login: async () => ({ ok: false, reason: 'unavailable' }), logout: vi.fn() }}>
    <RepositoryIntegrationProvider createAccess={factory}><MemoryRouter initialEntries={[`/workspace/admin/${section}`]}>
      <WorkspacePage role={user?.role ?? 'admin'}/>
    </MemoryRouter></RepositoryIntegrationProvider>
  </AuthContext.Provider>;
  const view = render(tree(h.fixture.users.find((u) => u.id === 'fixture:admin')!));
  return { ...view, h, switchUser: (user: User | null) => view.rerender(tree(user)) };
}
const accountRow = (name = 'Synthetic learner A') => screen.getByRole('heading', { name }).closest('tr')!;
const block = () => within(accountRow() as HTMLElement).getByRole('button', { name: 'Block account' });
const saved = () => screen.findByText('Your changes have been saved.');

describe('Isolated Admin account consumers', () => {
  it.each(['users', 'teachers'])('loads and truthfully saves on %s with no legacy data context', async (section) => {
    const view = open(section);
    const name = section === 'users' ? 'Synthetic learner A' : 'Synthetic teacher B';
    await screen.findByRole('heading', { name });
    const row = section === 'users' ? accountRow() : accountRow(name);
    fireEvent.click(within(row as HTMLElement).getByRole('button', { name: 'Block account' }));
    await saved(); expect(view.h.persisted().users.find((a) => a.name === name)?.status).toBe('blocked');
    fireEvent.click(within((section === 'users' ? accountRow() : accountRow(name)) as HTMLElement).getByRole('button', { name: 'Restore access' }));
    await waitFor(() => expect(view.h.persisted().users.find((a) => a.name === name)?.status).toBe('active'));
    await waitFor(() => expect(screen.getByText('Your changes have been saved.')).toBeInTheDocument());
  });
  it('disables pending applicant block/restore actions', async () => {
    open('teachers'); await screen.findByText('Pending accounts require application review.');
    const row = accountRow('Synthetic teacher A');
    expect(within(row).getByRole('button', { name: 'Block account' })).toBeDisabled();
  });
  it('shows an honest empty account list', async () => {
    const f = fixture(); f.users = f.users.filter((u) => u.role !== 'student'); f.notes = []; f.studyPlan = {}; f.attempts = []; f.practiceHistory = []; f.submissions = []; f.grading = []; f.forumPosts = []; f.notifications = [];
    open('users', repositoryHarness(f)); expect(await screen.findByText('There are no accounts to show.')).toBeInTheDocument();
  });
  it('retains failed intent, emits no success, and explicitly retries', async () => {
    const view = open(); await screen.findByRole('heading', { name: 'Synthetic learner A' }); view.h.memory.failWrite = true; fireEvent.click(block());
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be saved'); expect(screen.queryByText('Your changes have been saved.')).not.toBeInTheDocument();
    expect(view.h.persisted().revision).toBe(0); expect(block()).toBeDisabled();
    view.h.memory.failWrite = false; fireEvent.click(screen.getByRole('button', { name: 'Retry save' })); await saved(); expect(view.h.persisted().users[0].status).toBe('blocked');
  });
  it('prevents duplicate clicks and does not announce success before persistence completes', async () => {
    const h = repositoryHarness(fixture()); const entered = deferred<void>(); const release = deferred<void>(); let calls = 0;
    const factory: RepositoryAccessFactory = (resolve) => {
      const a = h.createAccess(resolve); return { ...a, repositories: { ...a.repositories, users: { ...a.repositories.users, setStatus: async (...args) => {
        ++calls; entered.resolve(); await release.promise; return a.repositories.users.setStatus(...args);
      } } } };
    };
    open('users', h, factory); await screen.findByRole('heading', { name: 'Synthetic learner A' });
    await act(async () => { fireEvent.click(block()); await entered.promise; });
    expect(block()).toBeDisabled(); fireEvent.click(block()); expect(calls).toBe(1); expect(screen.queryByText('Your changes have been saved.')).not.toBeInTheDocument();
    await act(async () => release.resolve()); await saved(); expect(h.persisted().revision).toBe(1);
  });
  it('reports a stale revision and requires explicit reload before a new action', async () => {
    const h = repositoryHarness(fixture()); const factory: RepositoryAccessFactory = (resolve) => {
      const a = h.createAccess(resolve); return { ...a, repositories: { ...a.repositories, users: { ...a.repositories.users, setStatus: async (...args) => {
        const newer = h.persisted(); newer.revision++; h.external(newer); return a.repositories.users.setStatus(...args);
      } } } };
    };
    open('users', h, factory); await screen.findByRole('heading', { name: 'Synthetic learner A' }); fireEvent.click(block());
    expect(await screen.findByRole('alert')).toHaveTextContent('Reload'); expect(h.persisted().users[0].status).toBe('active');
    expect(screen.queryByRole('button', { name: 'Retry save' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reload saved data' })); await screen.findByRole('heading', { name: 'Synthetic learner A' }); expect(block()).toBeEnabled();
  });
  it('removes private content when scoped principal revalidation finds a blocked account', async () => {
    const view = open(); await screen.findByRole('heading', { name: 'Synthetic learner A' }); const next = view.h.persisted(); next.revision++;
    next.users[4].status = 'blocked'; await act(async () => view.h.external(next));
    expect(await screen.findByRole('alert')).toHaveTextContent('permission'); expect(screen.queryByText('Synthetic learner A')).not.toBeInTheDocument();
  });
  it('ignores an already committed former-account response across A -> B -> A', async () => {
    const h = repositoryHarness(fixture()); const committed = deferred<void>(); const release = deferred<void>();
    const factory: RepositoryAccessFactory = (resolve) => {
      const a = h.createAccess(resolve); return { ...a, repositories: { ...a.repositories, users: { ...a.repositories.users, setStatus: async (...args) => {
        const result = await a.repositories.users.setStatus(...args); committed.resolve(); await release.promise; return result;
      } } } };
    };
    const view = open('users', h, factory); await screen.findByRole('heading', { name: 'Synthetic learner A' });
    await act(async () => { fireEvent.click(block()); await committed.promise; }); expect(h.persisted().users[0].status).toBe('blocked');
    view.switchUser(h.fixture.users[5]); await screen.findByRole('heading', { name: 'Synthetic learner A' });
    view.switchUser(h.fixture.users[4]); await screen.findByRole('heading', { name: 'Synthetic learner A' });
    await act(async () => release.resolve()); expect(screen.queryByText('Your changes have been saved.')).not.toBeInTheDocument();
    expect(screen.queryByText(/cancelled|rolled back/i)).not.toBeInTheDocument(); expect(h.persisted().users[0].status).toBe('blocked');
  });
  it('does not authorize a former account request after an A -> B -> A lifetime change before the write', async () => {
    const h = repositoryHarness(fixture()); const entered = deferred<void>(); const release = deferred<void>(); const done = deferred<void>();
    const factory: RepositoryAccessFactory = (resolve) => {
      const a = h.createAccess(resolve); return { ...a, repositories: { ...a.repositories, users: { ...a.repositories.users, setStatus: async (...args) => {
        entered.resolve(); await release.promise; const result = await a.repositories.users.setStatus(...args); done.resolve(); return result;
      } } } };
    };
    const view = open('users', h, factory); await screen.findByRole('heading', { name: 'Synthetic learner A' });
    await act(async () => { fireEvent.click(block()); await entered.promise; });
    view.switchUser(h.fixture.users[5]); await screen.findByRole('heading', { name: 'Synthetic learner A' });
    view.switchUser(h.fixture.users[4]); await screen.findByRole('heading', { name: 'Synthetic learner A' });
    await act(async () => { release.resolve(); await done.promise; }); expect(h.persisted().revision).toBe(0); expect(h.persisted().users[0].status).toBe('active');
  });
  it('keeps a later account status read when an older successful commit response arrives', async () => {
    const h = repositoryHarness(fixture()); const committed = deferred<void>(); const release = deferred<void>();
    const factory: RepositoryAccessFactory = (resolve) => {
      const a = h.createAccess(resolve); return { ...a, repositories: { ...a.repositories, users: { ...a.repositories.users, setStatus: async (...args) => {
        const result = await a.repositories.users.setStatus(...args); committed.resolve(); await release.promise; return result;
      } } } };
    };
    open('users', h, factory); await screen.findByRole('heading', { name: 'Synthetic learner A' });
    await act(async () => { fireEvent.click(block()); await committed.promise; });
    const later = h.persisted(); later.revision++; later.users[0].status = 'active'; await act(async () => h.external(later));
    await screen.findByRole('heading', { name: 'Synthetic learner A' }); expect(block()).toBeDisabled();
    await act(async () => release.resolve()); await saved(); expect(block()).toBeEnabled();
    expect(within(accountRow() as HTMLElement).queryByRole('button', { name: 'Restore access' })).not.toBeInTheDocument(); expect(h.persisted().revision).toBe(2);
  });
});
describe('Isolated Admin application consumer', () => {
  it('approves explicit differing IDs, removes the reviewed item and gives no email-delivery success', async () => {
    const view = open('applications'); await screen.findByText('Synthetic Applicant'); expect(screen.queryByText('PRIVATE EVIDENCE')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Approve' })); await saved();
    expect(await screen.findByText('There are no volunteer applications awaiting review.')).toBeInTheDocument();
    expect(view.h.persisted().applications[0].status).toBe('approved'); expect(view.h.persisted().users[2].status).toBe('active');
    expect(screen.getByText(/Email delivery is unavailable/)).toBeInTheDocument(); expect(screen.queryByText(/email (was )?sent/i)).not.toBeInTheDocument();
  });
  it('requires a decline reason and persists a rejected application while keeping the applicant pending', async () => {
    const view = open('applications'); await screen.findByText('Synthetic Applicant'); fireEvent.click(screen.getByRole('button', { name: 'Decline' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Check');
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Please retain this reason.' } }); fireEvent.click(screen.getByRole('button', { name: 'Decline' }));
    await saved(); expect(view.h.persisted().applications[0]).toMatchObject({status:'rejected',decisionReason:'Please retain this reason.'}); expect(view.h.persisted().users[2].status).toBe('pending'); expect(view.h.persisted().revision).toBe(1);
  });
  it('retains reason and original edit revision through failure and refresh, then reports conflict', async () => {
    const view = open('applications'); await screen.findByText('Synthetic Applicant'); fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Original review intent' } });
    view.h.memory.failWrite = true; fireEvent.click(screen.getByRole('button', { name: 'Approve' })); await screen.findByRole('alert');
    view.h.memory.failWrite = false; const next = view.h.persisted(); next.revision++; await act(async () => view.h.external(next));
    expect(await screen.findByRole('textbox')).toHaveValue('Original review intent'); fireEvent.click(screen.getByRole('button', { name: 'Retry save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Reload'); expect(view.h.persisted().applications[0].status).toBe('pending');
    expect(screen.getByRole('textbox')).toHaveValue('Original review intent');
  });
  it('clears previous-account review input immediately on switching Admin accounts', async () => {
    const view = open('applications'); await screen.findByText('Synthetic Applicant'); fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Private A draft' } });
    view.switchUser(view.h.fixture.users[5]); expect(screen.queryByDisplayValue('Private A draft')).not.toBeInTheDocument(); expect(await screen.findByRole('textbox')).toHaveValue('');
  });
  it('renders unavailable and forbidden states truthfully without legacy fallback', async () => {
    const h = repositoryHarness(fixture()); const gate = deferred<void>(); let calls = 0;
    const factory: RepositoryAccessFactory = (resolve) => {
      const a = h.createAccess(resolve); return { ...a, reads: { ...a.reads, applications: { pendingReview: async () => {
        if (++calls === 1) { await gate.promise; return { ok: false as const, error: { code: 'not-ready' as const, message: 'Application review is unavailable.', retryable: true } }; }
        return a.reads.applications.pendingReview();
      } } } };
    };
    const view = open('applications', h, factory); expect(screen.getByText('Loading applications…')).toBeInTheDocument();
    await act(async () => gate.resolve()); expect(await screen.findByRole('alert')).toHaveTextContent('unavailable');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' })); await screen.findByText('Synthetic Applicant');
    view.switchUser({ ...h.fixture.users[0], role: 'admin' }); expect(await screen.findByRole('alert')).toHaveTextContent('permission'); expect(screen.queryByText('Synthetic Applicant')).not.toBeInTheDocument();
  });
});

const posts = (r: WorkspaceReads) => r.forum.list();
function ScopedForumProbe() {
  const q = useRepositoryQuery(posts);
  return <>{q.state.status === 'ready' ? q.state.value.data.map((p) => <p key={p.id}>{p.body}</p>) : <p>Refreshing Forum</p>}</>;
}
it('scoped invalidation removes content when a verified external visibility commit revokes access', async () => {
  const h = repositoryHarness(); const user = h.fixture.users[2];
  render(<AuthContext.Provider value={{ user, role: 'teacher', isAuthenticated: true, login: async () => ({ ok: false, reason: 'unavailable' }), logout: vi.fn() }}>
    <RepositoryIntegrationProvider createAccess={h.createAccess}><ScopedForumProbe/></RepositoryIntegrationProvider>
  </AuthContext.Provider>);
  await screen.findByText('Public synthetic discussion.'); const next = h.persisted(); next.revision++; next.forumPosts[0].visibility = 'ONLY_ME';
  await act(async () => h.external(next)); await waitFor(() => expect(screen.queryByText('Public synthetic discussion.')).not.toBeInTheDocument());
  expect(screen.queryByText('Private synthetic content.')).not.toBeInTheDocument();
});

it('allows Admin to view but not edit a managed student profile',async()=>{
 const view=open('users'); const row=(await screen.findByRole('heading',{name:'Synthetic learner A'})).closest('tr')!;
 expect(within(row).queryByRole('button',{name:'Edit profile'})).not.toBeInTheDocument();
 fireEvent.click(within(row).getByRole('button',{name:'View'}));
 const dialog=await screen.findByRole('dialog',{name:'Account details'});
 expect(await within(dialog).findByText('Full name')).toBeInTheDocument();
 expect(within(dialog).queryByRole('button',{name:'Edit profile'})).not.toBeInTheDocument();
 expect(within(dialog).queryByRole('textbox')).not.toBeInTheDocument();
 view.unmount();view.h.storage.dispose();
});

it('reviews a pending teacher inside account details and requires actual evidence or a decline reason',async()=>{
 const h=repositoryHarness(fixture()),factory:RepositoryAccessFactory=resolve=>({...h.createAccess(resolve),runtimeEnabled:true});
 const view=open('teachers',h,factory);
 await screen.findByRole('button',{name:'Review application'});
 fireEvent.click(screen.getByRole('button',{name:'Review application'}));
 const dialog=await screen.findByRole('dialog',{name:'Account details'});
 expect(await within(dialog).findByText(/No certificate file on record/)).toBeInTheDocument();
 fireEvent.click(within(dialog).getByRole('button',{name:'Approve'}));
 expect(await within(dialog).findByText('Review the uploaded certificate before approving.')).toBeInTheDocument();
 fireEvent.click(within(dialog).getByRole('button',{name:'Decline'}));
 expect(await within(dialog).findByText('Enter the reason for declining this application.')).toBeInTheDocument();
 fireEvent.change(within(dialog).getByLabelText('Decision reason (required when declining)'),{target:{value:'Certificate missing'}});
 fireEvent.click(within(dialog).getByRole('button',{name:'Decline'}));
 fireEvent.click(within(dialog).getByRole('button',{name:'Confirm decline'}));
 await waitFor(()=>expect(h.persisted().applications[0].status).toBe('rejected'));
 expect(h.persisted().users[2].status).toBe('pending');
 expect(h.persisted().applications[0].decisionReason).toBe('Certificate missing');
 view.unmount();h.storage.dispose();
});
