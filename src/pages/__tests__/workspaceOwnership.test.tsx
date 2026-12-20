import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../../contexts/AuthContext';
import { RepositoryIntegrationProvider } from '../../contexts/RepositoryIntegrationContext';
import { ToastProvider } from '../../components/ui/Toast';
import { createRepositoryFixture } from '../../services/repositories/mockFixtures';
import type { User } from '../../types/user';
import { deferred, repositoryHarness } from '../../test/repositoryHarness';
import type { RepositoryAccessFactory, Revisioned } from '../../services/repositories/revisionAccess';
import type { OwnedNote, Result } from '../../services/domain/contracts';
import { WorkspacePage } from '../WorkspacePages';

const fixture = createRepositoryFixture();
function renderWorkspace(path: string, user: User, harness = repositoryHarness(), factory = harness.createAccess) {
  const tree = (current: User | null) => <AuthContext.Provider value={{
    user: current, role: current?.role ?? 'guest', isAuthenticated: Boolean(current),
    login: async () => ({ ok: false, reason: 'unavailable' }), logout: vi.fn()
  }}>
    <RepositoryIntegrationProvider createAccess={factory}><ToastProvider><MemoryRouter initialEntries={[path]}>
      <WorkspacePage role={current?.role ?? user.role} />
    </MemoryRouter></ToastProvider></RepositoryIntegrationProvider>
  </AuthContext.Provider>;
  const rendered = render(tree(user));
  return { ...rendered, harness, switchUser: (next: User | null) => rendered.rerender(tree(next)) };
}

describe('Workspace ownership in actual selected consumers - Q03/Q04, BU-002/020', () => {
  it('Student Home counts and previews contain only the current learner', async () => {
    renderWorkspace('/workspace/student', fixture.users[0]);
    expect((await screen.findByText('saved notes')).previousElementSibling).toHaveTextContent('1');
    expect(screen.queryByText('Reading practice B')).not.toBeInTheDocument();
  });
  it('Notes does not render the other learner private content', async () => {
    renderWorkspace('/workspace/student/notes', fixture.users[0]);
    expect(await screen.findByText('Learning note A')).toBeInTheDocument();
    expect(screen.queryByText('Learning note B')).not.toBeInTheDocument();
  });
  it('Study Plan does not render the other learner task', async () => {
    renderWorkspace('/workspace/student/study-plan', fixture.users[0]);
    expect(await screen.findByText('Reading practice A')).toBeInTheDocument();
    expect(screen.queryByText('Reading practice B')).not.toBeInTheDocument();
  });
  it('Teacher Home counts only its own grading records', async () => {
    renderWorkspace('/workspace/teacher', fixture.users[2]);
    expect((await screen.findByText('Grading records')).nextElementSibling).toHaveTextContent(/^1$/);
  });
  it('Grading History does not render another teacher private feedback', async () => {
    renderWorkspace('/workspace/teacher/grading-history', fixture.users[2]);
    expect(await screen.findByText('Synthetic feedback from teacher a.')).toBeInTheDocument();
    expect(screen.queryByText('Synthetic feedback from teacher b.')).not.toBeInTheDocument();
  });
});

describe('Scoped Student and Teacher state - rendered React, no live AppData provider', () => {
  it('does not fall back to a different writable source for unintegrated routes', () => {
    const h = repositoryHarness(); renderWorkspace('/workspace/student/mocks', fixture.users[0], h);
    expect(screen.getByRole('heading', { name: 'Page unavailable' })).toBeInTheDocument();
    expect(h.memory.writes).toBe(0); expect(screen.getByRole('link', { name: 'Back to your workspace' })).toHaveAttribute('href', '/workspace/student');
  });
  it.each(['a', 'b'])('shows Student %s counts and authorized previews', async (suffix) => {
    const user = fixture.users.find((u) => u.id === `fixture:student:${suffix}`)!;
    renderWorkspace('/workspace/student', user);
    expect((await screen.findByText('saved notes')).previousElementSibling).toHaveTextContent('1');
    expect(screen.getByText(`Reading practice ${suffix.toUpperCase()}`)).toBeInTheDocument();
    expect(screen.queryByText(`Reading practice ${suffix === 'a' ? 'B' : 'A'}`)).not.toBeInTheDocument();
    expect(screen.getByText('unread updates').previousElementSibling).toHaveTextContent('2');
  });
  it.each(['a', 'b'])('uses the same Teacher %s scope on Home and History', async (suffix) => {
    const user = fixture.users.find((u) => u.id === `fixture:teacher:${suffix}`)!;
    const home = renderWorkspace('/workspace/teacher', user);
    expect((await screen.findByText('Grading records')).nextElementSibling).toHaveTextContent(/^1$/);
    expect(screen.getByRole('link', { name: 'Open Forum' })).toHaveAttribute('href', '/workspace/teacher/forum');
    expect(screen.queryByText('Submission queue')).not.toBeInTheDocument();
    expect(screen.getByText(`Synthetic feedback from teacher ${suffix}.`)).toBeInTheDocument();
    expect(screen.queryByText(`Synthetic feedback from teacher ${suffix === 'a' ? 'b' : 'a'}.`)).not.toBeInTheDocument();
    home.unmount(); renderWorkspace('/workspace/teacher/grading-history', user);
    expect(await screen.findByText(`Synthetic feedback from teacher ${suffix}.`)).toBeInTheDocument();
    expect(screen.queryByText(`Synthetic feedback from teacher ${suffix === 'a' ? 'b' : 'a'}.`)).not.toBeInTheDocument();
  });
  it.each([
    ['/workspace/student/notes', 'You have no saved notes yet.', 0],
    ['/workspace/student/study-plan', 'You have no study tasks yet.', 0],
    ['/workspace/student/history', 'Your practice activities will appear here.', 0],
    ['/workspace/teacher/grading-history', 'Your grading history will appear after you submit feedback.', 2],
  ] as const)('renders a valid empty state at %s', async (path, message, userIndex) => {
    const empty = createRepositoryFixture(); empty.notes = []; empty.studyPlan = {}; empty.practiceHistory = []; empty.grading = [];
    const h = repositoryHarness(empty); renderWorkspace(path, empty.users[userIndex], h);
    expect(await screen.findByText(message)).toBeInTheDocument(); expect(h.memory.writes).toBe(0);
  });
  it('preserves Practice History owner isolation, including after account switch', async () => {
    const view = renderWorkspace('/workspace/student/history', fixture.users[0]);
    expect(await screen.findByText('Historical practice A')).toBeInTheDocument();
    view.switchUser(fixture.users[1]); expect(screen.queryByText('Historical practice A')).not.toBeInTheDocument();
    expect(await screen.findByText('Historical practice B')).toBeInTheDocument();
  });
  it('preserves notification recipient isolation across switching accounts', async () => {
    const view = renderWorkspace('/workspace/student/notifications', fixture.users[0]);
    expect(await screen.findByText('Your feedback is available.')).toBeInTheDocument();
    expect(screen.queryByText('Your practice reminder.')).not.toBeInTheDocument();
    view.switchUser(fixture.users[1]); expect(screen.queryByText('Your feedback is available.')).not.toBeInTheDocument();
    expect(await screen.findByText('Your practice reminder.')).toBeInTheDocument();
  });
  it('clears Notes immediately on switch and logout', async () => {
    const view = renderWorkspace('/workspace/student/notes', fixture.users[0]);
    expect(await screen.findByText('Learning note A')).toBeInTheDocument();
    view.switchUser(fixture.users[1]); expect(screen.queryByText('Learning note A')).not.toBeInTheDocument();
    expect(await screen.findByText('Learning note B')).toBeInTheDocument();
    view.switchUser(null); expect(screen.queryByText('Learning note B')).not.toBeInTheDocument();
    expect(await screen.findByRole('alert')).toHaveTextContent('Please sign in');
  });
  it('clears teacher A feedback before rendering teacher B feedback', async () => {
    const view = renderWorkspace('/workspace/teacher/grading-history', fixture.users[2]);
    expect(await screen.findByText('Synthetic feedback from teacher a.')).toBeInTheDocument();
    view.switchUser(fixture.users[3]); expect(screen.queryByText('Synthetic feedback from teacher a.')).not.toBeInTheDocument();
    expect(await screen.findByText('Synthetic feedback from teacher b.')).toBeInTheDocument();
  });
  it('ignores teacher A history arriving after the teacher B session is established', async () => {
    const h = repositoryHarness(); const release = deferred<void>(); const entered = deferred<void>(); let calls = 0;
    const factory: RepositoryAccessFactory = (resolve) => {
      const a = h.createAccess(resolve);
      return {
        ...a, reads: {
          ...a.reads, grading: {
            ...a.reads.grading, mine: async () => {
              const result = await a.reads.grading.mine(); if (++calls === 1) { entered.resolve(); await release.promise; } return result;
            }
          }
        }
      };
    };
    const view = renderWorkspace('/workspace/teacher/grading-history', fixture.users[2], h, factory); await entered.promise;
    view.switchUser(fixture.users[3]); expect(await screen.findByText('Synthetic feedback from teacher b.')).toBeInTheDocument();
    await act(async () => release.resolve());
    expect(screen.getByText('Synthetic feedback from teacher b.')).toBeInTheDocument();
    expect(screen.queryByText('Synthetic feedback from teacher a.')).not.toBeInTheDocument();
  });
});

describe('Request generation boundaries in actual Notes consumer - Q11/Q17', () => {
  it('shows loading, handles a read error, and retries truthfully', async () => {
    const h = repositoryHarness(); const gate = deferred<Result<Revisioned<OwnedNote[]>>>(); let calls = 0;
    const factory: RepositoryAccessFactory = (resolve) => {
      const access = h.createAccess(resolve);
      return {
        ...access, reads: {
          ...access.reads, learning: {
            ...access.reads.learning,
            notes: () => ++calls === 1 ? gate.promise : access.reads.learning.notes()
          }
        }
      };
    };
    renderWorkspace('/workspace/student/notes', fixture.users[0], h, factory);
    expect(screen.getByRole('status')).toHaveTextContent('Loading');
    await act(async () => gate.resolve({ ok: false, error: { code: 'storage-read-failed', message: 'Your notes could not be loaded.', retryable: true } }));
    expect(screen.getByRole('alert')).toHaveTextContent('Your notes could not be loaded.');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Learning note A')).toBeInTheDocument();
  });
  it('ignores an older response after a newer response', async () => {
    const h = repositoryHarness(); const release = deferred<void>(); const entered = deferred<void>(); let calls = 0;
    const factory: RepositoryAccessFactory = (resolve) => {
      const a = h.createAccess(resolve);
      return {
        ...a, reads: {
          ...a.reads, learning: {
            ...a.reads.learning, notes: async () => {
              const response = await a.reads.learning.notes(); if (++calls === 1) { entered.resolve(); await release.promise; } return response;
            }
          }
        }
      };
    };
    renderWorkspace('/workspace/student/notes', fixture.users[0], h, factory); await entered.promise;
    const updated = h.persisted(); updated.revision++; updated.notes[0].heading = 'Newer authorized note';
    act(() => h.external(updated)); expect(await screen.findByText('Newer authorized note')).toBeInTheDocument();
    await act(async () => release.resolve());
    expect(screen.getByText('Newer authorized note')).toBeInTheDocument(); expect(screen.queryByText('Learning note A')).not.toBeInTheDocument();
  });
  it('ignores the original A response after A -> B -> A', async () => {
    const h = repositoryHarness(); const release = deferred<void>(); const entered = deferred<void>(); let calls = 0;
    const factory: RepositoryAccessFactory = (resolve) => {
      const a = h.createAccess(resolve);
      return {
        ...a, reads: {
          ...a.reads, learning: {
            ...a.reads.learning, notes: async () => {
              const response = await a.reads.learning.notes(); if (++calls === 1) { entered.resolve(); await release.promise; } return response;
            }
          }
        }
      };
    };
    const view = renderWorkspace('/workspace/student/notes', fixture.users[0], h, factory); await entered.promise;
    view.switchUser(fixture.users[1]); expect(await screen.findByText('Learning note B')).toBeInTheDocument();
    const updated = h.persisted(); updated.revision++; updated.notes[0].heading = 'New A session note'; act(() => h.external(updated));
    view.switchUser(fixture.users[0]); expect(screen.queryByText('Learning note B')).not.toBeInTheDocument();
    expect(await screen.findByText('New A session note')).toBeInTheDocument();
    await act(async () => release.resolve());
    expect(screen.getByText('New A session note')).toBeInTheDocument(); expect(screen.queryByText('Learning note A')).not.toBeInTheDocument();
  });
});

describe('Study Plan rendered mutation lifecycle - same-read revision and no false success', () => {
  it('commits an own task, supports subsequent mutation and preserves it after recreation', async () => {
    const h = repositoryHarness(); const view = renderWorkspace('/workspace/student/study-plan', fixture.users[0], h);
    const box = await screen.findByRole('checkbox', { name: /Reading practice A/ });
    fireEvent.click(box); expect(await screen.findByText('Your study plan has been saved.')).toBeInTheDocument();
    expect(screen.getByRole('checkbox')).toBeChecked(); expect(h.persisted().revision).toBe(1);
    fireEvent.click(screen.getByRole('checkbox')); await waitFor(() => expect(h.persisted().revision).toBe(2));
    await waitFor(() => expect(screen.getByRole('checkbox')).not.toBeChecked());
    fireEvent.click(screen.getByRole('checkbox')); await waitFor(() => expect(h.persisted().revision).toBe(3));
    await waitFor(() => expect(screen.getByRole('checkbox')).toBeChecked());
    view.unmount(); renderWorkspace('/workspace/student/study-plan', fixture.users[0], h);
    expect(await screen.findByRole('checkbox')).toBeChecked(); expect(h.persisted().studyPlan['2026-11-27'][1].done).toBe(false);
  });
  it('retains unsaved checkbox intent on write failure and retries with the original read revision', async () => {
    const h = repositoryHarness(); renderWorkspace('/workspace/student/study-plan', fixture.users[0], h);
    const box = await screen.findByRole('checkbox'); h.memory.failWrite = true; fireEvent.click(box);
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be saved');
    expect(screen.getByRole('checkbox')).toBeChecked(); expect(h.persisted().revision).toBe(0);
    expect(screen.queryByText('Your study plan has been saved.')).not.toBeInTheDocument();
    h.memory.failWrite = false; fireEvent.click(screen.getByRole('button', { name: 'Retry save' }));
    expect(await screen.findByText('Your study plan has been saved.')).toBeInTheDocument(); expect(h.persisted().revision).toBe(1);
  });
  it('does not attach a refreshed revision to an old unsaved edit', async () => {
    const h = repositoryHarness(); renderWorkspace('/workspace/student/study-plan', fixture.users[0], h);
    const box = await screen.findByRole('checkbox'); h.memory.failWrite = true; fireEvent.click(box); await screen.findByRole('alert');
    h.memory.failWrite = false; const newer = h.persisted(); newer.revision = 1;
    act(() => h.external(newer)); await screen.findByRole('checkbox');
    fireEvent.click(screen.getByRole('button', { name: 'Retry save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Reload the saved plan');
    expect(h.persisted().revision).toBe(1); expect(h.persisted().studyPlan['2026-11-27'][0].done).toBe(false);
    expect(screen.getByRole('checkbox')).toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Reload saved plan' }));
    expect(await screen.findByRole('checkbox')).not.toBeChecked();
  });
  it('prevents duplicate interaction while saving and withholds a late former-account success', async () => {
    const h = repositoryHarness(); const committed = deferred<void>(); const release = deferred<void>(); let writes = 0;
    const factory: RepositoryAccessFactory = (resolve) => {
      const a = h.createAccess(resolve);
      return {
        ...a, repositories: {
          ...a.repositories, learning: {
            ...a.repositories.learning, setTaskDone: async (...args) => {
              writes++; const result = await a.repositories.learning.setTaskDone(...args); committed.resolve(); await release.promise; return result;
            }
          }
        }
      };
    };
    const view = renderWorkspace('/workspace/student/study-plan', fixture.users[0], h, factory);
    const box = await screen.findByRole('checkbox');
    await act(async () => { fireEvent.click(box); await committed.promise; });
    await waitFor(() => expect(screen.getByRole('checkbox')).toBeDisabled()); fireEvent.click(screen.getByRole('checkbox')); expect(writes).toBe(1);
    expect(h.persisted().studyPlan['2026-11-27'][0].done).toBe(true);
    view.switchUser(fixture.users[1]); expect(await screen.findByRole('checkbox', { name: /Reading practice B/ })).not.toBeChecked();
    await act(async () => release.resolve()); expect(screen.queryByText('Your study plan has been saved.')).not.toBeInTheDocument();
    expect(screen.queryByText(/cancelled/i)).not.toBeInTheDocument(); expect(screen.queryByText('Reading practice A')).not.toBeInTheDocument();
  });
  it.each([false, true])('does not regress newer state when an old commit reply arrives (refresh pending: %s)', async (delayRefresh) => {
    const h = repositoryHarness(); const committed = deferred<void>(); const releaseCommit = deferred<void>();
    const readingNewer = deferred<void>(); const releaseRead = deferred<void>();
    const factory: RepositoryAccessFactory = (resolve) => {
      const a = h.createAccess(resolve);
      return {
        ...a, reads: {
          ...a.reads, learning: {
            ...a.reads.learning, plan: async () => {
              const r = await a.reads.learning.plan();
              if (delayRefresh && r.ok && r.value.revision === 2) { readingNewer.resolve(); await releaseRead.promise; }
              return r;
            }
          }
        }, repositories: {
          ...a.repositories, learning: {
            ...a.repositories.learning, setTaskDone: async (...args) => {
              const r = await a.repositories.learning.setTaskDone(...args); committed.resolve(); await releaseCommit.promise; return r;
            }
          }
        }
      };
    };
    renderWorkspace('/workspace/student/study-plan', fixture.users[0], h, factory);
    const box = await screen.findByRole('checkbox');
    await act(async () => { fireEvent.click(box); await committed.promise; });
    const newer = h.persisted(); newer.revision = 2; newer.studyPlan['2026-11-27'][0].done = false;
    act(() => h.external(newer));
    if (delayRefresh) await readingNewer.promise;
    else await screen.findByRole('checkbox');
    await act(async () => releaseCommit.resolve());
    if (delayRefresh) await act(async () => releaseRead.resolve());
    await waitFor(() => expect(screen.getByRole('checkbox')).not.toBeChecked());
    expect(h.persisted().revision).toBe(2);
  });
  it('supports keyboard task interaction without an early success message', async () => {
    const h = repositoryHarness(); const started = deferred<void>(); const release = deferred<void>();
    const factory: RepositoryAccessFactory = (resolve) => {
      const a = h.createAccess(resolve);
      return {
        ...a, repositories: {
          ...a.repositories, learning: {
            ...a.repositories.learning, setTaskDone: async (...args) => {
              started.resolve(); await release.promise; return a.repositories.learning.setTaskDone(...args);
            }
          }
        }
      };
    };
    const { default: userEvent } = await import('@testing-library/user-event'); const keyboard = userEvent.setup();
    renderWorkspace('/workspace/student/study-plan', fixture.users[0], h, factory);
    const box = await screen.findByRole('checkbox'); box.focus(); expect(box).toHaveFocus();
    await keyboard.keyboard(' '); await started.promise;
    expect(screen.queryByText('Your study plan has been saved.')).not.toBeInTheDocument();
    expect(screen.getByRole('checkbox')).toBeDisabled(); await act(async () => release.resolve());
    expect(await screen.findByText('Your study plan has been saved.')).toBeInTheDocument();
  });
});
