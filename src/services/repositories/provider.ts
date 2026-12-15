import { failure, type DomainRepositories, type Result } from '../domain/contracts';
import type { HttpTransport } from '../http/httpTransport';
import { createMockRepositories, type MockRepositoryOptions } from './mockRepositories';
import type { RepositoryAccessFactory } from './revisionAccess';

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

export function createApiRepositoryAccessFactory(transport: HttpTransport): RepositoryAccessFactory {
  const unavailable = (feature: string) => async () => failure('unsupported', `${feature} is not integrated in API mode yet.`);
  const auth = unavailable('Authentication');
  const users = unavailable('User management');
  const learning = unavailable('Learning tools');
  const practice = unavailable('Practice');
  const content = unavailable('Question Bank');
  const forum = unavailable('Forum');
  const grading = unavailable('Grading');
  const notifications = unavailable('Notifications');
  const applications = unavailable('Volunteer applications');

  return () => ({
    apiTransport: transport,
    repositories: {
      users: { me: auth, managed: users, updateProfile: users, setStatus: users },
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
      users: { me: auth, managed: users },
      learning: { notes: learning, plan: learning, history: learning },
      attempts: { get: practice, catalog: practice, session: practice },
      content: { published: content },
      forum: { list: forum },
      grading: { mine: grading, forSubmission: grading },
      notifications: { mine: notifications },
      applications: { pendingReview: applications },
    },
  });
}
