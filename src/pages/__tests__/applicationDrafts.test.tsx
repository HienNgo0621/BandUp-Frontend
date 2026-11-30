import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../../contexts/AuthContext';
import { RepositoryIntegrationProvider } from '../../contexts/RepositoryIntegrationContext';
import type { ApplicationRepository } from '../../services/domain/contracts';
import type { DomainSnapshot } from '../../services/domain/schema';
import type { RepositoryAccessFactory } from '../../services/repositories/revisionAccess';
import type { Invalidation } from '../../services/storage/snapshotPersistence';
import { deferred, repositoryHarness } from '../../test/repositoryHarness';
import type { User } from '../../types/user';
import { WorkspacePage } from '../WorkspacePages';

// Independent synthetic records: application IDs never establish account linkage.
function pendingFixture(ids = ['__proto__']): DomainSnapshot {
  return {
    schemaVersion: 2, revision: 19, migratedAt: null, legacy: {}, migrationReview: [], preferences: {}, supportMessages: [],
    users: [
      { id: 'round1:admin:A', name: 'Round One Admin A', role: 'admin', status: 'active', label: 'Admin' },
      { id: 'round1:admin:B', name: 'Round One Admin B', role: 'admin', status: 'active', label: 'Admin' },
      { id: 'round1:student', name: 'Unrelated learner', role: 'student', status: 'active', label: 'Learner' },
      ...ids.map((_, i) => ({ id: `round1:teacher:${i}`, name: `Candidate ${i}`, role: 'teacher' as const, status: 'pending' as const, label: 'Teacher' })),
    ],
    applications: ids.map((id, i) => ({ id, ownerId: `round1:teacher:${i}`, first: 'Candidate', last: String(i),
      email: `candidate${i}@example.test`, qualification: `Qualification ${i}`, status: 'pending', submittedAt: 3, evidence: 'PRIVATE PROOF' })),
    notes: [{ id: 'round1:note', ownerId: 'round1:student', type: 'Other', heading: 'Unrelated private note', meaning: 'Preserve exactly' }],
    notifications: [{ id: 'round1:message', recipientId: 'round1:student', content: 'Unrelated private message', createdAt: 1, readBy: [] }],
    studyPlan: {}, practiceHistory: [], questionBank: [], attempts: [], submissions: [], grading: [], registrations: [],
    forumTopics: [], forumPosts: [], forumComments: [], forumReports: [],
  };
}
const stores: ReturnType<typeof repositoryHarness>[] = [];
const stops: (() => void)[] = [];
const releases: (() => void)[] = [];
function harness(ids?: string[]) { const h = repositoryHarness(pendingFixture(ids)); stores.push(h); return h; }
function gate() { const d = deferred<void>(); releases.push(() => d.resolve()); return d; }
type Decide = ApplicationRepository['decide'];
function open(h: ReturnType<typeof harness>, intercept?: (write: Decide, args: Parameters<Decide>) => ReturnType<Decide>) {
  const calls = vi.fn<(...args: Parameters<Decide>) => void>();
  const factory: RepositoryAccessFactory = (resolve) => {
    const access = h.createAccess(resolve);
    return { ...access, repositories: { ...access.repositories, applications: { ...access.repositories.applications,
      decide: (...args) => { calls(...args); return intercept ? intercept(access.repositories.applications.decide, args) : access.repositories.applications.decide(...args); },
    } } };
  };
  const tree = (user: User) => <AuthContext.Provider value={{ user, role: user.role, isAuthenticated: true,
    login: async () => ({ ok: false, reason: 'unavailable' }), logout: vi.fn() }}>
    <RepositoryIntegrationProvider createAccess={factory}><MemoryRouter initialEntries={['/workspace/admin/applications']}>
      <WorkspacePage role="admin"/>
    </MemoryRouter></RepositoryIntegrationProvider>
  </AuthContext.Provider>;
  const view = render(tree(h.fixture.users[0]));
  return { ...view, calls, switchUser: (user: User) => view.rerender(tree(user)) };
}
const card = (index = 0) => screen.getByRole('heading', { name: `Candidate ${index}` }).closest<HTMLElement>('.card')!;
const reason = (index = 0) => within(card(index)).getByRole('textbox');
const approve = (index = 0) => within(card(index)).getByRole('button', { name: 'Approve' });
const saved = () => screen.findByText('Your changes have been saved.');
afterEach(async () => {
  await act(async () => releases.splice(0).forEach((release) => release()));
  cleanup(); stops.splice(0).forEach((stop) => stop()); stores.splice(0).forEach((h) => h.storage.dispose()); vi.restoreAllMocks();
});

describe('FIX-01B4-01 opaque application draft keys', () => {
  it('approves __proto__ at original revision 19 with an untouched optional reason and exactly one coupled commit', async () => {
    const h = harness(); const before = h.persisted(); const events = vi.fn<(event: Invalidation) => void>();
    stops.push(h.storage.subscribe(events)); const view = open(h);
    await screen.findByRole('heading', { name: 'Candidate 0' }); expect(reason()).toHaveValue('');
    fireEvent.click(approve());
    await waitFor(() => expect({ dispatches: view.calls.mock.calls.length, revision: h.persisted().revision,
      status: h.persisted().applications[0].status }).toEqual({ dispatches: 1, revision: 20, status: 'approved' }));
    await saved();
    expect(view.calls).toHaveBeenCalledExactlyOnceWith('__proto__', 'approved', '', { expectedRevision: 19, operationId: expect.any(String) });
    expect(events).toHaveBeenCalledExactlyOnceWith({ reason: 'commit', revision: 20 });
    const actual = h.persisted(); const when = actual.applications[0].decidedAt;
    expect(when).toEqual(expect.any(Number));
    const expected = structuredClone(before); expected.revision = 20; expected.users[3].status = 'active';
    Object.assign(expected.applications[0], { status: 'approved', decisionReason: '', decidedBy: before.users[0].id, decidedAt: when });
    expected.notifications.push({ id: 'application-approved:__proto__', recipientId: before.users[3].id,
      content: 'Your Teacher / Volunteer application has been approved. Email delivery is unavailable in this mock.',
      createdAt: when!, readBy: [], relatedEntityId: '__proto__' });
    expect(actual).toEqual(expected);
    expect(await screen.findByText('There are no volunteer applications awaiting review.')).toBeInTheDocument();
    expect(screen.getByText(/Email delivery is unavailable in this mock/)).toBeInTheDocument();
    expect(screen.queryByText(/email (was |has been )?sent/i)).not.toBeInTheDocument();
    expect(screen.queryByText('PRIVATE PROOF')).not.toBeInTheDocument();
  });

  it.each(['constructor', 'prototype', 'toString', 'hasOwnProperty', 'ordinary:application'])('approves opaque ID %s without an explicit draft', async (id) => {
    const h = harness([id]); const view = open(h); await screen.findByRole('heading', { name: 'Candidate 0' });
    expect(reason()).toHaveValue(''); fireEvent.click(approve()); await saved();
    expect(view.calls).toHaveBeenCalledExactlyOnceWith(id, 'approved', '', { expectedRevision: 19, operationId: expect.any(String) });
    expect(h.persisted().revision).toBe(20); expect(h.persisted().users[3].status).toBe('active');
    expect(h.persisted().notifications.filter((n) => n.relatedEntityId === id)).toHaveLength(1);
  });

  it.each(['__proto__', 'constructor', 'prototype', 'toString', 'hasOwnProperty', 'ordinary:application'])('preserves an explicitly edited reason for %s', async (id) => {
    const h = harness([id]); const view = open(h); await screen.findByRole('heading', { name: 'Candidate 0' });
    fireEvent.change(reason(), { target: { value: 'Initial reason' } });
    fireEvent.change(reason(), { target: { value: '  Verified qualifications  ' } });
    expect(reason()).toHaveValue('  Verified qualifications  '); fireEvent.click(approve()); await saved();
    expect(view.calls).toHaveBeenCalledExactlyOnceWith(id, 'approved', '  Verified qualifications  ', { expectedRevision: 19, operationId: expect.any(String) });
    expect(h.persisted().applications[0].decisionReason).toBe('Verified qualifications');
    expect(h.persisted().notifications.filter((n) => n.relatedEntityId === id)).toHaveLength(1);
  });

  it('keeps multiple drafts independent through updates and cleanup, preserving the original revision of remaining edits', async () => {
    const h = harness(['__proto__', 'constructor', 'ordinary:third']); const view = open(h);
    await screen.findByRole('heading', { name: 'Candidate 0' });
    fireEvent.change(reason(0), { target: { value: 'First original draft' } });
    fireEvent.change(reason(1), { target: { value: 'Second original draft' } });
    fireEvent.change(reason(0), { target: { value: 'First updated draft' } });
    expect(reason(1)).toHaveValue('Second original draft'); expect(reason(2)).toHaveValue('');
    fireEvent.click(approve(0)); await saved();
    expect(screen.queryByRole('heading', { name: 'Candidate 0' })).not.toBeInTheDocument();
    expect(reason(1)).toHaveValue('Second original draft'); expect(reason(2)).toHaveValue('');
    expect(h.persisted().applications[1]).toEqual(h.fixture.applications[1]);
    expect(h.persisted().users[4]).toEqual(h.fixture.users[4]);
    // A never-edited application uses its own latest authorized review read.
    fireEvent.click(approve(2)); await waitFor(() => expect(h.persisted().revision).toBe(21)); await saved();
    expect(view.calls.mock.calls[1]).toEqual(['ordinary:third', 'approved', '', { expectedRevision: 20, operationId: expect.any(String) }]);
    expect(reason(1)).toHaveValue('Second original draft');
    fireEvent.change(reason(1), { target: { value: 'Second updated draft' } }); fireEvent.click(approve(1));
    expect(await screen.findByRole('alert')).toHaveTextContent('Reload');
    expect(view.calls.mock.calls[2]).toEqual(['constructor', 'approved', 'Second updated draft', { expectedRevision: 19, operationId: expect.any(String) }]);
    expect(h.persisted().applications[1].status).toBe('pending'); expect(h.persisted().revision).toBe(21);
    expect(reason(1)).toHaveValue('Second updated draft');
  });

  it('retains the reason and original revision after a failed approval, then retries only on explicit interaction', async () => {
    const h = harness(); const before = h.persisted(); const events = vi.fn(); stops.push(h.storage.subscribe(events));
    const view = open(h); await screen.findByRole('heading', { name: 'Candidate 0' });
    fireEvent.change(reason(), { target: { value: 'Retain after failure' } }); h.memory.failWrite = true;
    fireEvent.click(approve()); expect(await screen.findByRole('alert')).toHaveTextContent('could not be saved');
    expect(reason()).toHaveValue('Retain after failure'); expect(h.persisted()).toEqual(before); expect(events).not.toHaveBeenCalled();
    expect(view.calls).toHaveBeenCalledTimes(1); expect(screen.queryByText('Your changes have been saved.')).not.toBeInTheDocument();
    h.memory.failWrite = false; fireEvent.click(screen.getByRole('button', { name: 'Retry save' })); await saved();
    expect(view.calls).toHaveBeenCalledTimes(2);
    for (const args of view.calls.mock.calls) expect(args).toEqual(['__proto__', 'approved', 'Retain after failure', { expectedRevision: 19, operationId: expect.any(String) }]);
    expect(h.persisted().revision).toBe(20); expect(h.persisted().applications[0].decisionReason).toBe('Retain after failure');
    expect(events).toHaveBeenCalledExactlyOnceWith({ reason: 'commit', revision: 20 });
    expect(h.persisted().notifications.filter((n) => n.relatedEntityId === '__proto__')).toHaveLength(1);
  });

  it('does not rebase a failed draft onto an independent refresh and explicitly resets it on reload', async () => {
    const h = harness(['toString']); const view = open(h); await screen.findByRole('heading', { name: 'Candidate 0' });
    fireEvent.change(reason(), { target: { value: 'Original revision reason' } }); h.memory.failWrite = true;
    fireEvent.click(approve()); await screen.findByRole('alert'); h.memory.failWrite = false;
    const changed = h.persisted(); changed.revision = 20; changed.applications[0].qualification = 'Independently updated qualification';
    await act(async () => h.external(changed)); await screen.findByText(/Independently updated qualification/);
    expect(reason()).toHaveValue('Original revision reason');
    fireEvent.click(screen.getByRole('button', { name: 'Retry save' })); expect(await screen.findByRole('alert')).toHaveTextContent('Reload');
    expect(view.calls.mock.calls[1][3].expectedRevision).toBe(19); expect(h.persisted()).toEqual(changed);
    expect(reason()).toHaveValue('Original revision reason');
    fireEvent.click(screen.getByRole('button', { name: 'Reload saved data' }));
    await screen.findByRole('heading', { name: 'Candidate 0' }); expect(reason()).toHaveValue('');
    fireEvent.change(reason(), { target: { value: 'Reviewed fresh revision' } }); fireEvent.click(approve()); await saved();
    expect(view.calls.mock.calls[2][3].expectedRevision).toBe(20); expect(h.persisted().revision).toBe(21);
  });

  it('disables duplicate decisions while pending and creates one notification for the opaque ID', async () => {
    const h = harness(); const entered = gate(); const release = gate(); const events = vi.fn(); stops.push(h.storage.subscribe(events));
    const view = open(h, async (write, args) => { entered.resolve(); await release.promise; return write(...args); });
    await screen.findByRole('heading', { name: 'Candidate 0' });
    await act(async () => { fireEvent.click(approve()); await entered.promise; });
    expect(approve()).toBeDisabled(); expect(reason()).toBeDisabled();
    expect(screen.getByText('Saving your changes…')).toBeInTheDocument(); fireEvent.click(approve());
    expect(view.calls).toHaveBeenCalledTimes(1); expect(h.persisted().revision).toBe(19);
    await act(async () => release.resolve()); await saved();
    expect(h.persisted().revision).toBe(20); expect(events).toHaveBeenCalledTimes(1);
    expect(h.persisted().notifications.filter((n) => n.relatedEntityId === '__proto__')).toHaveLength(1);
  });

  it('clears special-ID drafts across A to B to A without reviving previous-account input', async () => {
    const h = harness(); const view = open(h); await screen.findByRole('heading', { name: 'Candidate 0' });
    fireEvent.change(reason(), { target: { value: 'Private Admin A draft' } });
    view.switchUser(h.fixture.users[1]); await screen.findByRole('heading', { name: 'Candidate 0' }); expect(reason()).toHaveValue('');
    fireEvent.change(reason(), { target: { value: 'Private Admin B draft' } });
    view.switchUser(h.fixture.users[0]); await screen.findByRole('heading', { name: 'Candidate 0' }); expect(reason()).toHaveValue('');
    expect(screen.queryByDisplayValue(/Private Admin/)).not.toBeInTheDocument();
    fireEvent.click(approve()); await saved();
    expect(view.calls).toHaveBeenCalledExactlyOnceWith('__proto__', 'approved', '', { expectedRevision: 19, operationId: expect.any(String) });
  });

  it('keeps an opaque-ID decision committed when its response becomes obsolete across A to B to A', async () => {
    const h = harness(); const committed = gate(); const release = gate();
    const view = open(h, async (write, args) => { const result = await write(...args); committed.resolve(); await release.promise; return result; });
    await screen.findByRole('heading', { name: 'Candidate 0' });
    await act(async () => { fireEvent.click(approve()); await committed.promise; }); expect(h.persisted().revision).toBe(20);
    view.switchUser(h.fixture.users[1]); await screen.findByText('There are no volunteer applications awaiting review.');
    view.switchUser(h.fixture.users[0]); await screen.findByText('There are no volunteer applications awaiting review.');
    await act(async () => release.resolve()); expect(screen.queryByText('Your changes have been saved.')).not.toBeInTheDocument();
    expect(screen.queryByText(/cancelled|rolled back/i)).not.toBeInTheDocument();
    expect(view.calls).toHaveBeenCalledTimes(1); expect(h.persisted().applications[0].status).toBe('approved');
    expect(h.persisted().notifications.filter((n) => n.relatedEntityId === '__proto__')).toHaveLength(1);
  });

  it('retains required-reason validation and the unsupported rejection boundary for __proto__', async () => {
    const h = harness(); const before = h.persisted(); const view = open(h); await screen.findByRole('heading', { name: 'Candidate 0' });
    fireEvent.click(within(card()).getByRole('button', { name: 'Decline' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Check the supplied information');
    expect(view.calls.mock.calls[0]).toEqual(['__proto__', 'rejected', '', { expectedRevision: 19, operationId: expect.any(String) }]);
    fireEvent.change(reason(), { target: { value: 'Rejection requires an approved account policy' } });
    fireEvent.click(within(card()).getByRole('button', { name: 'Decline' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('account status after rejection needs an approved policy');
    expect(reason()).toHaveValue('Rejection requires an approved account policy'); expect(h.persisted()).toEqual(before);
    expect(screen.queryByText('Your changes have been saved.')).not.toBeInTheDocument();
  });
});
