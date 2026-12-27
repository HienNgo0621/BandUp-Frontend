import type { HttpTransport } from '../http/httpTransport';
import type { PracticeCatalogueRepository } from '../domain/practiceCatalogue';
import type { PracticeAttemptRepository } from '../domain/practiceAttempt';
import type { AdminQuestionBankRepository } from '../domain/adminQuestionBank';
import type { ApiMediaUploads } from './apiMediaUploads';
import type { AdminForumRepository, ApiForumRepository } from './apiForum';
import type {LearningTargets} from '../domain/learningTargets';
import type {ForumCommentView} from '../domain/contracts';
import { failure, type DomainRepositories, type Principal, type Result, type ContentSummary } from '../domain/contracts';
import type { AuthorTest } from '../domain/questionAuthoring';
import { inspectSnapshot, serializeSnapshot } from '../storage/snapshotCodec';
import { createMockRepositories, type MockRepositoryOptions } from './mockRepositories';

/** Data and mock revision describe one validated read, not latest-at-return data. */
export interface Revisioned<T> { data: T; revision: number }
type RevisionedMethods<T> = {
  [K in keyof T]: T[K] extends (...args: infer A) => Promise<Result<infer V>>
    ? (...args: A) => Promise<Result<Revisioned<V>>> : never;
};
export interface WorkspaceReads {
  content: RevisionedMethods<Pick<DomainRepositories['content'], 'published'>> & { managed?: () => Promise<Result<Revisioned<ContentSummary[]>>>; authoring?: (id: string) => Promise<Result<Revisioned<AuthorTest>>> };
  attempts: RevisionedMethods<Pick<DomainRepositories['attempts'], 'get' | 'catalog' | 'session'>> & {analysis?:(skill:'Reading'|'Listening')=>Promise<Result<Revisioned<import('../domain/historyAnalytics').HistoryAnalysis>>>};
  users: RevisionedMethods<Pick<DomainRepositories['users'], 'me' | 'managed'>> & {managedDetail?:(id:string)=>Promise<Result<Revisioned<import('../domain/contracts').ManagedAccountDetail>>>};
  applications: RevisionedMethods<Pick<DomainRepositories['applications'], 'pendingReview'>> & {managed?:()=>Promise<Result<Revisioned<import('../domain/contracts').OwnedApplication[]>>>};
  learning: RevisionedMethods<Pick<DomainRepositories['learning'], 'notes' | 'plan' | 'history'>> & {targets?:()=>Promise<Result<Revisioned<LearningTargets>>>};
  grading: RevisionedMethods<Pick<DomainRepositories['grading'],'mine'|'forSubmission'>>;
  notifications: RevisionedMethods<Pick<DomainRepositories['notifications'], 'mine'>>;
  forum: RevisionedMethods<Pick<DomainRepositories['forum'], 'list'>> & {moderationArchive?:()=>Promise<Result<Revisioned<import('../domain/contracts').ModerationArchiveItem[]>>>;reports?:()=>Promise<Result<Revisioned<import('../domain/contracts').ModerationItem[]>>>;comments?:(id:string)=>Promise<Result<Revisioned<ForumCommentView[]>>>};
}
export interface RepositoryAccess {
  repositories: DomainRepositories;
  reads: WorkspaceReads;
  practiceEnabled?: boolean;
  runtimeEnabled?: boolean;
  apiTransport?: HttpTransport;
  apiPracticeSources?: (skill:'Reading'|'Listening',signal?:AbortSignal)=>Promise<Result<string[]>>;
  apiGradingQueue?:()=>Promise<Result<Revisioned<import('../domain/contracts').OwnedForumPost[]>>>;
  apiBankLifecycle?: (id:string,action:'publish'|'archive'|'delete'|'restore')=>Promise<Result<{id:string;message:string}>>;
  practiceCatalogue?: PracticeCatalogueRepository;
  practiceAttempts?: PracticeAttemptRepository;
  adminQuestionBank?: AdminQuestionBankRepository;
  mediaUploads?: ApiMediaUploads;
  apiForum?: ApiForumRepository;
  adminForum?: AdminForumRepository;
}
export type RepositoryAccessFactory = (resolvePrincipal: () => Principal | null, isCurrent?: () => boolean) => RepositoryAccess;

/** Opt-in decorator: existing method signatures and authorization stay intact.
 * Each read gets its own capture; parallel calls cannot exchange revisions.
 * No storage acquisition, initialization, migration, cache or Express semantics.
 */
export function createMockRepositoryAccess(options: MockRepositoryOptions): RepositoryAccess {
  async function versioned<T>(query: (repositories: DomainRepositories) => Promise<Result<T>>): Promise<Result<Revisioned<T>>> {
    let revision: number | undefined;
    const bound = createMockRepositories({ ...options, storage: {
      compareAndSwap: (expected, candidate) => options.storage.compareAndSwap(expected, candidate),
      subscribe: (listener) => options.storage.subscribe(listener),
      read: async () => {
        const raw = await options.storage.read();
        if (!raw.ok || raw.value === null) return raw;
        const encoded = serializeSnapshot(raw.value); if (!encoded.ok) return encoded;
        const valid = inspectSnapshot(encoded.value); if (!valid.ok) return valid;
        if (valid.value.version !== 2) return failure('migration-pending', 'Your saved data needs review before continuing.');
        // Return this exact validated snapshot to the accepted repository. It
        // revalidates and projects it; no second storage read supplies revision.
        revision = valid.value.snapshot.revision;
        return { ok: true, value: valid.value.snapshot };
      },
    } });
    const result = await query(bound);
    if (!result.ok) return result;
    return revision === undefined ? failure('invalid-state', 'Your saved data could not be verified.')
      : { ok: true, value: { data: result.value, revision } };
  }
  return {
    repositories: createMockRepositories(options),
    practiceEnabled: options.enableAttemptWorkflows === true,
    reads: {
      content: { published: () => versioned(r => r.content.published()), authoring: id => versioned<AuthorTest>(r => r.content.getAuthoring ? r.content.getAuthoring(id) : Promise.resolve(failure('unsupported','Question Bank authoring is unavailable.'))), managed: () => versioned<ContentSummary[]>(r => r.content.managed ? r.content.managed() : Promise.resolve(failure('unsupported', 'Question Bank management is unavailable.'))) },
      attempts: { analysis:skill=>versioned(r=>r.attempts.analysis?.(skill)??Promise.resolve(failure('unsupported','Analytics unavailable.'))), get: (id) => versioned((r) => r.attempts.get(id)),
        catalog: () => versioned((r) => r.attempts.catalog()), session: (id) => versioned((r) => r.attempts.session(id)) },
      users: { me: () => versioned((r) => r.users.me()), managed: () => versioned((r) => r.users.managed()),managedDetail:id=>versioned(r=>r.users.managedDetail?.(id)??Promise.resolve(failure('unsupported','Account detail is unavailable.'))) },
      applications: { pendingReview: () => versioned((r) => r.applications.pendingReview()),managed:()=>versioned(r=>r.applications.managed?.()??Promise.resolve(failure('unsupported','Application history unavailable.'))) },
      learning: { targets:()=>versioned<LearningTargets>(r=>r.learning.targets?.()??Promise.resolve(failure('unsupported','Learning targets unavailable.'))), notes: () => versioned((r) => r.learning.notes()), plan: () => versioned((r) => r.learning.plan()),
        history: () => versioned((r) => r.learning.history()) },
      grading: { mine: () => versioned((r) => r.grading.mine()), forSubmission: (id) => versioned((r) => r.grading.forSubmission(id)) },
      notifications: { mine: () => versioned((r) => r.notifications.mine()) },
      forum: { moderationArchive:()=>versioned(r=>r.forum.moderationArchive?.()??Promise.resolve(failure('unsupported','Archive unavailable.'))), reports:()=>versioned(r=>r.forum.reports?.()??Promise.resolve(failure('unsupported','Report review unavailable.'))), list: () => versioned((r) => r.forum.list()), comments:id=>versioned<ForumCommentView[]>(r=>r.forum.comments?.(id)??Promise.resolve(failure('unsupported','Comments unavailable.'))) },
    },
  };
}
