import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../../contexts/AuthContext';
import { AppDataContext, type AppDataContextValue } from '../../contexts/AppDataContext';
import { ToastProvider } from '../../components/ui/Toast';
import { appDataService } from '../../services/appDataService';
import { createRepositoryFixture } from '../../services/repositories/mockFixtures';
import { WorkspacePage } from '../WorkspacePages';

// Characterization of unchanged normal-runtime legacy paths. All dependencies
// are injected/spied; these tests never acquire owner browser storage.
describe('Q06/Q07 legacy reproduction evidence (not runtime resolution)', () => {
  afterEach(() => vi.restoreAllMocks());
  function open(section: string) {
    const data = createRepositoryFixture();
    data.users[0].status = 'pending';
    data.applications.push({ id: 'different-application-id', ownerId: data.users[0].id,
      first: 'Synthetic', last: 'Applicant', email: 'synthetic@example.test', qualification: 'Synthetic qualification', status: 'pending', submittedAt: 1 });
    const context: AppDataContextValue = { data, users: data.users, questionBank: data.questionBank, notifications: data.notifications,
      updateUser: vi.fn(() => false), replaceQuestionBank: vi.fn(() => false), markNotificationRead: vi.fn(() => false),
      markAllNotificationsRead: vi.fn(() => false), refresh: vi.fn() };
    const user = data.users[4];
    render(<AuthContext.Provider value={{ user, role: 'admin', isAuthenticated: true, login: async () => ({ ok: false, reason: 'unavailable' }), logout: vi.fn() }}>
      <AppDataContext.Provider value={context}><ToastProvider><MemoryRouter initialEntries={[`/workspace/admin/${section}`]}>
        <WorkspacePage role="admin"/>
      </MemoryRouter></ToastProvider></AppDataContext.Provider>
    </AuthContext.Provider>);
    return { data, context };
  }
  it('Q06 shows account success after the legacy boolean writer rejected persistence', () => {
    const { context } = open('users');
    fireEvent.click(screen.getAllByRole('button', { name: 'Block account' })[0]);
    expect(context.updateUser).toHaveBeenCalledWith('fixture:student:a', { status: 'blocked' });
    expect(screen.getByRole('status')).toHaveTextContent('Account blocked.');
  });
  it('Q06 shows application success after the legacy snapshot writer returns null', () => {
    vi.spyOn(appDataService, 'update').mockReturnValue(null);
    open('applications'); fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
    expect(screen.getByRole('status')).toHaveTextContent('Application approved.');
  });
  it('Q07 changes the application but misses its explicitly owned account when IDs differ', () => {
    const update = vi.spyOn(appDataService, 'update').mockReturnValue(null);
    const { data } = open('applications');
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
    const saved = update.mock.calls[0][0](data);
    expect(saved.applications[0].status).toBe('approved');
    expect(saved.users[0].status).toBe('pending');
    expect(data.applications[0].id).not.toBe(data.users[0].id);
  });
});
