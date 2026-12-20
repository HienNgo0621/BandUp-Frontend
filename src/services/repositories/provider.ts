import {createUiRepositoryBridge} from '../adapters/bridge';
import type {RepositoryAccess} from './revisionAccess';
import type {User} from '../../types/user';
import { failure, type DomainRepositories, type Result } from '../domain/contracts';
import type { HttpRequest, HttpTransport } from '../http/httpTransport';
import { cancelled } from '../http/requestAbort';
import { createApiAuthService } from '../auth/apiAuthService';
import { createMockRepositories, type MockRepositoryOptions } from './mockRepositories';
import type { RepositoryAccessFactory } from './revisionAccess';
import { createApiPracticeCatalogue } from './apiPracticeCatalogue';
import { createApiPracticeAttempts } from './apiPracticeAttempts';
import { createApiAdminQuestionBank } from './apiAdminQuestionBank';
import { createApiMediaUploads } from './apiMediaUploads';
import { createApiAdminForum, createApiForum } from './apiForum';

export type ProviderConfiguration = { kind: 'mock'; options: MockRepositoryOptions } | {
  kind: 'express'; transport: HttpTransport;
  // Supplied only after Express DTOs, auth and routes have been confirmed.
  connect?: (transport: HttpTransport) => Result<DomainRepositories>;
};
export function selectRepositories(configuration: ProviderConfiguration): Result<DomainRepositories> {
  if (configuration.kind === 'mock') return { ok: true, value: createMockRepositories(configuration.options) };
  if (!configuration.connect) return failure('unsupported', 'The service connection is not available yet.');
  try { return configuration.connect(configuration.transport); }
  catch { return failure('not-ready', 'The service connection could not be prepared.'); }
}

export function createApiRepositoryAccessFactory(transport: HttpTransport,onProfile?:(u:User)=>void): RepositoryAccessFactory {
  const unavailable = (feature: string) => async () => failure('unsupported', `${feature} is not integrated in API mode yet.`);
  const profileRevision = unavailable('Profile editing');
  const users = unavailable('User management');
  const learning = unavailable('Learning tools');
  const practice = unavailable('Practice');
  const content = unavailable('Question Bank');
  const forum = unavailable('Forum');
  const grading = unavailable('Grading');
  const notifications = unavailable('Notifications');
  const applications = unavailable('Volunteer applications');

  return (resolvePrincipal, isCurrent = () => true) => {
    const scopedTransport: HttpTransport = {
      async request<T>(request: HttpRequest<T>): Promise<Result<T>> {
        if (!isCurrent()) return cancelled();
        const result = await transport.request(request);
        return isCurrent() ? result : cancelled();
      },
    };
    const auth = createApiAuthService(scopedTransport);
    const me = async (signal?: AbortSignal) => {
      if (!isCurrent()) return cancelled();
      const principal = resolvePrincipal();
      if (!principal) return failure('unauthenticated', 'Please sign in to continue.');
      const result = await auth.me(signal);
      if (result.ok && (result.value.id !== principal.userId || result.value.role !== principal.role)) {
        return failure('invalid-state', 'The active account changed. Please reload the page.');
      }
      return result;
    };
    const admin = (signal?:AbortSignal) => resolvePrincipal()?.role === 'admin'
      ? me(signal)
      : Promise.resolve(isCurrent() ? failure('forbidden', 'Question Bank management requires an Admin account.') : cancelled());
    const access:RepositoryAccess = {
      apiTransport: scopedTransport,
      apiForum: createApiForum(scopedTransport,resolvePrincipal,me),
      adminForum: createApiAdminForum(scopedTransport,admin),
      practiceCatalogue: createApiPracticeCatalogue(scopedTransport, resolvePrincipal()?.role === 'student' ? me : undefined),
      practiceAttempts: createApiPracticeAttempts(scopedTransport, signal => resolvePrincipal()?.role === 'student'
        ? me(signal)
        : Promise.resolve(isCurrent() ? failure('forbidden', 'Practice attempts require a Student account.') : cancelled())),
      adminQuestionBank: createApiAdminQuestionBank(scopedTransport,admin),
      mediaUploads: createApiMediaUploads(scopedTransport,admin,isCurrent),
      repositories: {
        users: { me, managed: users, updateProfile: users, setStatus: users },
        learning: { notes: learning, plan: learning, history: learning, setTaskDone: learning },
        attempts: { catalog: practice, session: practice, start: practice, get: practice, saveAnswers: practice, submit: practice },
        content: { published: content },
        forum: { list: forum, get: forum, setVisibility: forum },
        grading: { mine: grading, forSubmission: grading },
        notifications: { mine: notifications, markRead: notifications, markAllRead: notifications },
        applications: { pendingReview: applications, decide: applications },
        subscribe: () => () => {},
      },
      reads: {
        users: { me: profileRevision, managed: users },
        learning: { notes: learning, plan: learning, history: learning },
        attempts: { get: practice, catalog: practice, session: practice },
        content: { published: content },
        forum: { list: forum },
        grading: { mine: grading, forSubmission: grading },
        notifications: { mine: notifications },
        applications: { pendingReview: applications },
      },
    };
    return createUiRepositoryBridge(access,resolvePrincipal,me,onProfile);
  };
}
