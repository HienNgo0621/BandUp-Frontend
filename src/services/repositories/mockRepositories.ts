import { failure, type Commit, type DomainError, type DomainErrorCode, type DomainRepositories, type Principal, type Result, type WriteOptions } from '../domain/contracts';
import type { DomainSnapshot } from '../domain/schema';
import { isAuthorTest,validateTest,toQuestionBank,type AuthorAudit,type AuthorTest } from '../domain/questionAuthoring';
import { validateMediaForPublish } from '../domain/questionMedia';
import { isMockTestDraft,skillTitle,type MockTestDraft } from '../domain/mockTestDraft';
import type { AppRole } from '../../types/common';
import type { AppNotification } from '../../types/notification';
import { canReadForumPost, canReadForumVisibility, canSelectDraftVisibility } from '../domain/forumPolicy';
import { id } from '../domain/snapshotValidation';
import { inspectSnapshot, serializeSnapshot } from '../storage/snapshotCodec';
import type { SnapshotPersistence } from '../storage/snapshotPersistence';
import { isRecord } from '../storage/localStorageService';
import { mergeAnswers, objectiveQuestions, resultHistoryId, scoreObjective } from './attemptWorkflow';
import { readingCatalog, readingFilterMetadata, readingSections, readingSession } from './practiceSession';
import { isAvatarDataUrl } from '../domain/avatar';
import { accountView, ownAccountView, applicationView, attemptView, contentSummary, gradeView, historyView, noteView, notificationView, postView, taskView } from './projections';

export type MockOperation = 'users.me' | 'users.managed' | 'users.updateProfile' | 'users.setStatus' |
  'learning.notes' | 'learning.plan' | 'learning.history' | 'learning.setTaskDone' |
  'attempts.get' | 'attempts.catalog' | 'attempts.session' | 'attempts.start' | 'attempts.saveAnswers' | 'attempts.submit' | 'content.published' | 'content.managed' | 'content.getAuthoring' | 'content.saveAuthoring' | 'content.saveMockDraft' |
  'forum.list' | 'forum.get' | 'forum.setVisibility' | 'grading.mine' | 'grading.forSubmission' |
  'notifications.mine' | 'notifications.markRead' | 'notifications.markAllRead' | 'applications.pendingReview' | 'applications.decide';
export interface MockRepositoryOptions {
  storage: Pick<SnapshotPersistence, 'read' | 'compareAndSwap' | 'subscribe'>;
  // Configured by application composition, never by an operation's caller.
  resolvePrincipal: () => Principal | null | Promise<Principal | null>;
  failures?: Partial<Record<MockOperation, DomainErrorCode>>;
  // Explicit isolated B.4 composition. Preserve accepted B.2/B.3 deferrals for
  // existing compositions until they opt into the reviewed mutation workflows.
  enableMutationWorkflows?: boolean;
  enableAttemptWorkflows?: boolean;
}
interface Context { snapshot: DomainSnapshot; principal: Principal | null }
const ok = <T>(value: T): Result<T> => ({ ok: true, value });
const denied = () => failure('forbidden', 'You do not have permission to access this information.');
const missing = () => failure('not-found', 'This item is unavailable.');
const invalid = () => failure('validation', 'Check the supplied information and try again.');
const changed = () => failure('conflict', 'Your account or saved data changed. Please try again.', true);
const notSupported = () => failure('unsupported', 'This action is not available yet.');
const storageFailure = (error: DomainError, writing = false) => failure(error.code,
  error.code === 'conflict' ? 'Your saved data changed. Please try again.' : writing
    ? 'Your changes could not be saved. Please try again.' : 'Your saved data could not be read. Please try again.', error.retryable);

/** Opt-in and stateless: no live auth, storage acquisition, seed or migration. */
export function createMockRepositories(options: MockRepositoryOptions): DomainRepositories {
  // Intent binding only, instance-local, no replay cache or persistent ledger.
  const completedIntents = new Map<string, string>();
  async function principal(): Promise<Result<Principal | null>> {
    try {
      const value = await options.resolvePrincipal();
      if (value === null) return ok(null);
      if (!value || !id(value.userId) || !['student', 'teacher', 'admin'].includes(value.role)) return denied();
      return ok({ userId: value.userId, role: value.role });
    } catch { return failure('unauthenticated', 'Please sign in to continue.'); }
  }
  const same = (a: Principal | null, b: Principal | null) => a?.userId === b?.userId && a?.role === b?.role;
  async function stillCurrent(context: Context): Promise<Result<void>> {
    const current = await principal(); if (!current.ok) return current;
    return same(current.value, context.principal) ? ok(undefined) : changed();
  }
  async function load(operation: MockOperation, roles?: readonly AppRole[], publicRead = false): Promise<Result<Context>> {
    const before = await principal(); if (!before.ok) return before;
    if (before.value === null && !publicRead) return failure('unauthenticated', 'Please sign in to continue.');
    if (before.value && roles && !roles.includes(before.value.role)) return denied();
    if (options.failures?.[operation]) return failure(options.failures[operation], 'This action could not be completed. Please try again.');
    let raw: Awaited<ReturnType<MockRepositoryOptions['storage']['read']>>;
    try { raw = await options.storage.read(); }
    catch { return failure('storage-read-failed', 'Your saved data could not be read. Please try again.', true); }
    if (!raw.ok) return storageFailure(raw.error);
    if (raw.value === null) return failure('not-ready', 'Your saved data is not ready yet.');
    const encoded = serializeSnapshot(raw.value); if (!encoded.ok) return encoded;
    const valid = inspectSnapshot(encoded.value); if (!valid.ok) return valid;
    if (valid.value.version !== 2) return failure('migration-pending', 'Your saved data needs review before continuing.');
    const snapshot = valid.value.snapshot;
    if (before.value) {
      const user = snapshot.users.find((u) => u.id === before.value?.userId);
      if (!user || user.role !== before.value.role || !['active', 'muted'].includes(user.status)) return denied();
    }
    const context = { snapshot, principal: before.value };
    const current = await stillCurrent(context); return current.ok ? ok(context) : current;
  }
  const visibleNotification = (n: AppNotification, p: Principal) => n.recipientId === p.userId || n.recipientId === `all:${p.role}`;
  async function read<T>(operation: MockOperation, roles: readonly AppRole[] | undefined, select: (context: Context) => Result<T>, publicRead = false): Promise<Result<T>> {
    const context = await load(operation, roles, publicRead);
    return context.ok ? select(context.value) : context;
  }
  function writeOptions(value: WriteOptions, snapshot: DomainSnapshot, allowStale = false): Result<WriteOptions> {
    const encoded = serializeSnapshot(value); if (!encoded.ok) return invalid();
    const parsed: unknown = JSON.parse(encoded.value);
    if (!isRecord(parsed) || typeof parsed.expectedRevision !== 'number' || !Number.isSafeInteger(parsed.expectedRevision) ||
      parsed.expectedRevision < 0 || !id(parsed.operationId) || Object.keys(parsed).some((key) => !['expectedRevision', 'operationId'].includes(key))) return invalid();
    return (snapshot.revision === parsed.expectedRevision || (allowStale && parsed.expectedRevision < snapshot.revision)) ? ok({ expectedRevision: parsed.expectedRevision, operationId: parsed.operationId }) : changed();
  }
  async function save<T>(context: Context, write: WriteOptions, value: T, dirty: boolean, intent?: string): Promise<Result<Commit<T>>> {
    const revision = writeOptions(write, context.snapshot); if (!revision.ok) return revision;
    const binding = JSON.stringify([context.principal, intent]);
    if (intent && completedIntents.has(revision.value.operationId) && completedIntents.get(revision.value.operationId) !== binding) return changed();
    const current = await stillCurrent(context); if (!current.ok) return current;
    if (!dirty) {
      if (intent) completedIntents.set(revision.value.operationId, binding);
      return ok({ value, revision: context.snapshot.revision });
    }
    let committed: Result<void>;
    try { committed = await options.storage.compareAndSwap(revision.value.expectedRevision, context.snapshot); }
    catch { return failure('storage-write-failed', 'Your changes could not be saved. Please try again.', true); }
    if (!committed.ok) return storageFailure(committed.error, true);
    if (intent) completedIntents.set(revision.value.operationId, binding);
    // A completed commit cannot be undone on account switch. Do not return the
    // former account's projection to the new account; its actual storage event
    // remains factual invalidation, not a fabricated successful operation.
    const after = await stillCurrent(context);
    if (!after.ok) return failure('committed-obsolete', 'The changes were saved before your account changed. Refresh the current account to continue.');
    return ok({ value, revision: revision.value.expectedRevision + 1 });
  }
  async function unsupported(operation: MockOperation, roles: readonly AppRole[], target?: { collection: 'attempts' | 'forumPosts'; id: string }): Promise<Result<never>> {
    const context = await load(operation, roles); if (!context.ok) return context;
    if (target) {
      if (!id(target.id)) return invalid();
      const row = context.value.snapshot[target.collection].find((item) => item.id === target.id && item.ownerId === context.value.principal?.userId);
      if (!row) return missing();
    }
    return notSupported();
  }
  return {
    users: {
      managed: () => read('users.managed', ['admin'], ({ snapshot }) => ok(snapshot.users.map(accountView))),
      me: () => read('users.me', undefined, ({ snapshot, principal: p }) => {
        const user = snapshot.users.find((u) => u.id === p?.userId); return user ? ok(ownAccountView(user)) : missing();
      }),
      updateProfile: async (input, write) => {
        const context = await load('users.updateProfile'); if (!context.ok) return context;
        const encoded = serializeSnapshot(input); if (!encoded.ok) return invalid();
        const parsed: unknown = JSON.parse(encoded.value);
        if (!isRecord(parsed) || typeof parsed.name !== 'string' || !parsed.name.trim() || Object.keys(parsed).some((key) => !['name', 'avatarDataUrl'].includes(key))) return invalid();
        const avatar = parsed.avatarDataUrl;
        if (avatar !== undefined && avatar !== null && !isAvatarDataUrl(avatar)) return invalid();
        const user = context.value.snapshot.users.find((u) => u.id === context.value.principal?.userId); if (!user) return missing();
        const name = parsed.name.trim();
        const dirty = user.name !== name || (avatar !== undefined && (avatar === null ? user.profile?.avatarDataUrl !== undefined : user.profile?.avatarDataUrl !== avatar));
        user.name = name;
        if (avatar === null) { if (user.profile) delete user.profile.avatarDataUrl; }
        else if (avatar !== undefined) user.profile = { ...user.profile, avatarDataUrl: avatar };
        return save(context.value, write, ownAccountView(user), dirty);
      },
      setStatus: async (userId, status, write) => {
        if (!options.enableMutationWorkflows) return unsupported('users.setStatus', ['admin']);
        const context = await load('users.setStatus', ['admin']); if (!context.ok) return context;
        if (!id(userId) || !['active', 'blocked'].includes(status)) return invalid();
        const user = context.value.snapshot.users.find((u) => u.id === userId); if (!user) return missing();
        if (user.status === 'pending') return failure('unsupported', 'Pending accounts must be handled through application review.');
        if (!['active', 'blocked'].includes(user.status)) return notSupported();
        if (user.role === 'admin') {
          if (status === 'blocked' && user.status === 'active' && context.value.snapshot.users.filter((u) => u.role === 'admin' && u.status === 'active').length <= 1) return denied();
          return failure('unsupported', 'Administrator account changes require an approved account-management policy.');
        }
        const dirty = user.status !== status; user.status = status;
        return save(context.value, write, accountView(user), dirty, JSON.stringify(['status', userId, status]));
      },
    },
    learning: {
      notes: () => read('learning.notes', ['student'], ({ snapshot, principal: p }) => ok(snapshot.notes.filter((n) => n.ownerId === p?.userId).map(noteView))),
      plan: () => read('learning.plan', ['student'], ({ snapshot, principal: p }) => ok(Object.fromEntries(Object.entries(snapshot.studyPlan).flatMap(([day, tasks]) => {
        const owned = tasks.filter((t) => t.ownerId === p?.userId).map(taskView); return owned.length ? [[day, owned]] : [];
      })))),
      history: () => read('learning.history', ['student'], ({ snapshot, principal: p }) => ok(snapshot.practiceHistory.filter((h) => h.ownerId === p?.userId).map(historyView))),
      setTaskDone: async (taskId, done, write) => {
        const context = await load('learning.setTaskDone', ['student']); if (!context.ok) return context;
        if (!id(taskId) || typeof done !== 'boolean') return invalid();
        const task = Object.values(context.value.snapshot.studyPlan).flat().find((t) => t.id === taskId && t.ownerId === context.value.principal?.userId);
        if (!task) return missing();
        const dirty = task.done !== done; task.done = done; return save(context.value, write, taskView(task), dirty);
      },
    },
    attempts: {
      catalog: () => options.enableAttemptWorkflows ? read('attempts.catalog', ['student'], ({ snapshot, principal: p }) =>
        ok(readingCatalog(snapshot, p!.userId))) : unsupported('attempts.catalog', ['student']),
      session: (attemptId) => options.enableAttemptWorkflows ? read('attempts.session', ['student'], ({ snapshot, principal: p }) => {
        if (!id(attemptId)) return invalid();
        const attempt = snapshot.attempts.find(a => a.id === attemptId && a.ownerId === p?.userId);
        return attempt ? readingSession(snapshot, attempt) : missing();
      }) : unsupported('attempts.session', ['student']),
      start: async (setId, write) => {
        if (!options.enableAttemptWorkflows) return unsupported('attempts.start', ['student']);
        const context = await load('attempts.start', ['student']); if (!context.ok) return context;
        if (!id(setId)) return invalid();
        const { snapshot, principal: p } = context.value;
        const revision = writeOptions(write, snapshot); if (!revision.ok) return revision;
        const set = snapshot.questionBank.find(q => q.id === setId); if (!set) return missing();
        const content = readingSections(set); if (!content.ok) return content;
        const intent = JSON.stringify(['reading-start', setId]);
        const attemptId = 'practice:' + revision.value.operationId;
        const existingId = snapshot.attempts.find(a => a.id === attemptId);
        if (existingId) {
          if (existingId.ownerId !== p!.userId || existingId.questionSetId !== setId || existingId.skill !== 'Reading' ||
              !readingSession(snapshot, existingId).ok) return changed();
          return save(context.value, revision.value, attemptView(existingId), false, intent);
        }
        const open = snapshot.attempts.filter(a => a.ownerId === p!.userId && a.questionSetId === setId && a.status === 'in_progress' && a.remainingSeconds === undefined);
        if (open.length > 1) return failure('conflict', 'More than one saved activity exists. Select the attempt you want to resume.');
        if (open.length === 1) {
          if (!readingSession(snapshot, open[0]).ok) return notSupported();
          return save(context.value, revision.value, attemptView(open[0]), false, intent);
        }
        const now = Date.now();
        const attempt = { id: attemptId, ownerId: p!.userId, userId: p!.userId, questionSetId: setId, skill: 'Reading' as const,
          status: 'in_progress' as const, stage: 'Reading' as const, startedAt: now, createdAt: now, updatedAt: now, answers: [], flaggedQuestionIds: [] };
        snapshot.attempts.push(attempt);
        return save(context.value, revision.value, attemptView(attempt), true, intent);
      },
      get: (attemptId) => read('attempts.get', ['student'], ({ snapshot, principal: p }) => {
        if (!id(attemptId)) return invalid(); const attempt = snapshot.attempts.find((a) => a.id === attemptId && a.ownerId === p?.userId);
        return attempt ? ok(attemptView(attempt)) : missing();
      }),
      saveAnswers: async (attemptId, answers, write) => {
        if (!options.enableAttemptWorkflows) return unsupported('attempts.saveAnswers', ['student'], { collection: 'attempts', id: attemptId });
        const context = await load('attempts.saveAnswers', ['student']); if (!context.ok) return context;
        if (!id(attemptId)) return invalid();
        const { snapshot, principal: p } = context.value;
        const attempt = snapshot.attempts.find((a) => a.id === attemptId && a.ownerId === p?.userId);
        if (!attempt) return missing();
        if (attempt.status !== 'in_progress' || attempt.stage === 'Completed' || attempt.remainingSeconds === 0 || attempt.submittedAt !== undefined || attempt.result !== undefined)
          return failure('invalid-state', 'This attempt can no longer be edited.');
        const revision = writeOptions(write, snapshot); if (!revision.ok) return revision;
        const questions = objectiveQuestions(snapshot, attempt); if (!questions.ok) return questions;
        const merged = mergeAnswers(attempt, questions.value, answers); if (!merged.ok) return merged;
        const dirty = JSON.stringify(attempt.answers) !== JSON.stringify(merged.value);
        attempt.answers = merged.value;
        if (dirty) attempt.updatedAt = Math.max(Date.now(), attempt.startedAt, attempt.updatedAt ?? 0);
        return save(context.value, revision.value, attemptView(attempt), dirty, JSON.stringify(['attempt-answers', attemptId, merged.value]));
      },
      submit: async (attemptId, write) => {
        if (!options.enableAttemptWorkflows) return unsupported('attempts.submit', ['student'], { collection: 'attempts', id: attemptId });
        const context = await load('attempts.submit', ['student']); if (!context.ok) return context;
        if (!id(attemptId)) return invalid();
        const { snapshot, principal: p } = context.value;
        const index = snapshot.attempts.findIndex((a) => a.id === attemptId && a.ownerId === p?.userId);
        if (index < 0) return missing();
        const attempt = snapshot.attempts[index];
        const historyId = resultHistoryId(attemptId);
        const history = snapshot.practiceHistory.find((h) => h.id === historyId);
        const intent = JSON.stringify(['attempt-submit', attemptId]);
        if (attempt.status === 'completed') {
          // Read-only replay of a finalized result produced by this workflow.
          // It may return the current revision, never writes or rescores.
          const revision = writeOptions(write, snapshot, true); if (!revision.ok) return revision;
          const binding = JSON.stringify([p, intent]);
          if (completedIntents.has(revision.value.operationId) && completedIntents.get(revision.value.operationId) !== binding) return changed();
          if (!history || history.ownerId !== p?.userId || history.userId !== attempt.userId || history.skill !== attempt.skill ||
              attempt.submittedAt === undefined || history.timestamp !== attempt.submittedAt || history.score !== attempt.result.score ||
              typeof attempt.result.score !== 'number') return failure('invalid-state', 'This historical result is not available for submission replay.');
          const current = await stillCurrent(context.value); if (!current.ok) return current;
          completedIntents.set(revision.value.operationId, binding);
          return ok({ value: attemptView(attempt), revision: snapshot.revision });
        }
        if (attempt.status !== 'in_progress' || attempt.stage === 'Completed' || attempt.submittedAt !== undefined || attempt.result !== undefined || history)
          return failure('invalid-state', 'This attempt cannot be submitted.');
        const revision = writeOptions(write, snapshot); if (!revision.ok) return revision;
        const questions = objectiveQuestions(snapshot, attempt); if (!questions.ok) return questions;
        const result = scoreObjective(questions.value, attempt.answers); if (!result.ok) return result;
        const content = snapshot.questionBank.find((q) => q.id === attempt.questionSetId)!;
        const submittedAt = Math.max(Date.now(), attempt.startedAt, attempt.updatedAt ?? 0);
        const finalized = { ...attempt, status: 'completed' as const, stage: 'Completed' as const,
          submittedAt, updatedAt: submittedAt, result: result.value };
        snapshot.attempts[index] = finalized;
        snapshot.practiceHistory.unshift({ id: historyId, ownerId: attempt.ownerId, userId: attempt.userId,
          title: content.title, skill: attempt.skill, timestamp: submittedAt, score: result.value.score });
        return save(context.value, revision.value, attemptView(finalized), true, intent);
      },
    },
    content: { managed: () => read('content.managed', ['admin'], ({ snapshot }) => ok(snapshot.questionBank.map(q => ({ ...contentSummary(q), ...(q.authoring ? { authoringAvailable: true } : {}), ...(q.status === 'Draft' && q.skill === 'Mock Test' && q.mockDefinition ? { mockDraft: {id:q.id,title:q.title,components:q.mockDefinition.components} } : {}), ...(q.skill === 'Reading' ? { readingReady: readingSections(q).ok } : {}) })))),
      saveMockDraft: async (input, write) => {
        const context = await load('content.saveMockDraft', ['admin']); if (!context.ok) return context;
        if (!options.enableMutationWorkflows) return notSupported();
        const actor = context.value.principal;
        if (!actor || context.value.snapshot.users.find(u=>u.id===actor.userId)?.status!=='active') return denied();
        const checked=writeOptions(write,context.value.snapshot);if(!checked.ok)return checked;
        const encoded=serializeSnapshot(input);if(!encoded.ok)return invalid();
        const draft:unknown=JSON.parse(encoded.value);if(!isMockTestDraft(draft))return invalid();
        const snapshot=context.value.snapshot;
        const previous=snapshot.questionBank.find(q=>q.id===draft.id);
        if(previous&&(previous.status!=='Draft'||previous.skill!=='Mock Test'||!previous.mockDefinition||snapshot.attempts.some(a=>a.questionSetId===previous.id)))return failure('invalid-state','This set cannot be edited as a mock draft.');
        for(const c of draft.components){const set=snapshot.questionBank.find(q=>q.id===c.setId);if(!set||set.status!=='Published'||set.skill!==skillTitle(c.skill)||!set.authoring||set.authoring.test.status!=='PUBLISHED'||validateTest(set.authoring.test,true).length)return failure('validation','Select a valid published authored test for '+skillTitle(c.skill)+'.');}
        const audit=previous?.mockDefinition?.audit??[];if(audit.length>=2000)return failure('invalid-state','Audit limit reached.');
        const now=Date.now();const value:MockTestDraft={...draft,title:draft.title.trim()};
        const row={id:value.id,title:value.title,skill:'Mock Test' as const,status:'Draft' as const,createdAt:previous?.createdAt??now,updatedAt:now,mockDefinition:{components:value.components,audit:[...audit,{actorId:actor.userId,at:now}]}};
        snapshot.questionBank=previous?snapshot.questionBank.map(q=>q.id===row.id?row:q):[...snapshot.questionBank,row];
        return save(context.value,write,value,true,JSON.stringify(['mock-draft',value]));
      },
      getAuthoring: (setId) => read('content.getAuthoring', ['admin'], ({ snapshot }) => {
        if (!id(setId)) return invalid();
        const set = snapshot.questionBank.find(q => q.id === setId);
        return set?.authoring ? ok(set.authoring.test) : missing();
      }),
      saveAuthoring: async (input, publish, write) => {
        const context = await load('content.saveAuthoring', ['admin']); if (!context.ok) return context;
        if (!options.enableMutationWorkflows) return notSupported();
        const actor = context.value.principal;
        if (!actor || context.value.snapshot.users.find(u => u.id === actor.userId)?.status !== 'active') return denied();
        const checked = writeOptions(write, context.value.snapshot); if (!checked.ok) return checked;
        const encoded = serializeSnapshot(input); if (!encoded.ok || typeof publish !== 'boolean') return invalid();
        const parsed: unknown = JSON.parse(encoded.value);
        if (!isAuthorTest(parsed) || parsed.status !== 'DRAFT') return invalid();
        const issues = validateTest(parsed, publish);
        if (issues.length) return failure('validation', issues[0].path + ': ' + issues[0].message);
        const snapshot = context.value.snapshot;
        const previous = snapshot.questionBank.find(q => q.id === parsed.id);
        if (previous && (previous.status !== 'Draft' || !previous.authoring || snapshot.attempts.some(a => a.questionSetId === previous.id)))
          return failure('invalid-state', 'Published, referenced and legacy sets cannot be edited. Create a new test instead.');
        if (publish) {
          try { const issue = await validateMediaForPublish(parsed); if (issue) return failure('validation', issue); }
          catch { return failure('storage-unavailable', 'Media could not be verified.'); }
        }
        const audit = previous?.authoring?.audit ?? [];
        if (audit.length >= 2000) return failure('invalid-state', 'Audit limit reached. Create a new test.');
        const now = Date.now();
        const test: AuthorTest = {...parsed,status:publish?'PUBLISHED':'DRAFT'};
        const event: AuthorAudit = { actorId: actor.userId, at: now, action: publish?'publish':previous?'update':'create' };
        const events: AuthorAudit[] = !previous && publish ? [{actorId: actor.userId, at: now, action: 'create'},event] : [event];
        const row = toQuestionBank(test,[...audit,...events],previous?.createdAt??now,now);
        snapshot.questionBank = previous ? snapshot.questionBank.map(q => q.id === row.id ? row : q) : [...snapshot.questionBank,row];
        return save(context.value,write,test,true,JSON.stringify(['question-authoring',parsed,publish]));
      },
      published: () => read('content.published', undefined,
      ({ snapshot }) => ok(snapshot.questionBank.filter((q) => q.status === 'Published').map(q => {
        const summary = contentSummary(q);
        if (!options.enableAttemptWorkflows || q.skill !== 'Reading') return summary;
        const sections = readingSections(q);
        return sections.ok ? { ...summary, readingReady: true, ...readingFilterMetadata(sections.value) } : { ...summary, readingReady: false };
      })), true) },
    forum: {
      list: () => read('forum.list', undefined, ({ snapshot, principal: p }) => ok(snapshot.forumPosts
        .filter((post) => canReadForumPost(p?.role ?? 'guest', p?.userId ?? null, post)).map(postView)), true),
      get: (postId) => read('forum.get', undefined, ({ snapshot, principal: p }) => {
        if (!id(postId)) return invalid();
        const post = snapshot.forumPosts.find((row) => row.id === postId && canReadForumPost(p?.role ?? 'guest', p?.userId ?? null, row));
        return post ? ok(postView(post)) : missing();
      }, true),
      setVisibility: async (postId, visibility, write) => {
        if (!options.enableMutationWorkflows) return unsupported('forum.setVisibility', ['student', 'teacher', 'admin'], { collection: 'forumPosts', id: postId });
        const context = await load('forum.setVisibility', ['student']); if (!context.ok) return context;
        if (!id(postId) || !['PUBLIC', 'TEACHER_ONLY', 'ONLY_ME'].includes(visibility)) return invalid();
        const { snapshot, principal: p } = context.value;
        const post = snapshot.forumPosts.find((row) => row.id === postId && row.ownerId === p?.userId && row.authorId === p?.userId);
        if (!post) return missing();
        if (snapshot.users.find((u) => u.id === p!.userId)?.status !== 'active') return failure('unsupported', 'Forum changes for this account status require an approved policy.');
        if (!canSelectDraftVisibility(p!.role, p!.userId, post)) return failure('unsupported', 'Visibility changes after publication require an approved Forum policy.');
        const reverse = snapshot.submissions.filter((s) => s.relatedForumPostId === post.id);
        const submission = post.submissionId ? snapshot.submissions.find((s) => s.id === post.submissionId) : undefined;
        if ((post.submissionId && !submission) || reverse.length > 1 ||
          reverse.some((s) => s.id !== post.submissionId) || (submission &&
            (submission.ownerId !== p!.userId || submission.studentId !== p!.userId ||
              (submission.relatedForumPostId !== undefined && submission.relatedForumPostId !== post.id) ||
              snapshot.forumPosts.some((other) => other.id !== post.id && other.submissionId === submission.id))))
          return failure('invalid-state', 'The linked submission could not be verified.');
        if (submission && (submission.status !== 'draft' || snapshot.grading.some((g) => g.submissionId === submission.id))) return notSupported();
        if (submission && submission.visibility !== post.visibility) return failure('invalid-state', 'The linked visibility values need review.');
        const dirty = post.visibility !== visibility; post.visibility = visibility;
        if (submission) submission.visibility = visibility;
        return save(context.value, write, postView(post), dirty, JSON.stringify(['visibility', postId, visibility]));
      },
    },
    grading: {
      mine: () => read('grading.mine', ['teacher'], ({ snapshot, principal: p }) => ok(snapshot.grading.filter((g) => g.ownerId === p?.userId).map(gradeView))),
      forSubmission: (submissionId) => read('grading.forSubmission', ['student', 'teacher'], ({ snapshot, principal: p }) => {
        if (!id(submissionId)) return invalid();
        const submission = snapshot.submissions.find((s) => s.id === submissionId); if (!submission || !p) return missing();
        if (p.role === 'student' ? submission.ownerId !== p.userId : !canReadForumVisibility(p.role, p.userId, submission.studentId, submission.visibility)) return missing();
        return ok(snapshot.grading.filter((g) => g.submissionId === submissionId && (p.role === 'student' || g.ownerId === p.userId)).map(gradeView));
      }),
    },
    notifications: {
      mine: () => read('notifications.mine', undefined, ({ snapshot, principal: p }) => ok(p ? snapshot.notifications.filter((n) => visibleNotification(n, p)).map((n) => notificationView(n, p.userId)) : [])),
      markRead: async (notificationId, write) => {
        const context = await load('notifications.markRead'); if (!context.ok) return context;
        if (!id(notificationId)) return invalid(); const p = context.value.principal; if (!p) return denied();
        const notification = context.value.snapshot.notifications.find((n) => n.id === notificationId && visibleNotification(n, p)); if (!notification) return missing();
        const dirty = !notification.readBy.includes(p.userId); if (dirty) notification.readBy.push(p.userId);
        return save(context.value, write, notificationView(notification, p.userId), dirty);
      },
      markAllRead: async (write) => {
        const context = await load('notifications.markAllRead'); if (!context.ok) return context;
        const p = context.value.principal; if (!p) return denied(); let count = 0;
        for (const notification of context.value.snapshot.notifications) {
          if (visibleNotification(notification, p) && !notification.readBy.includes(p.userId)) { notification.readBy.push(p.userId); count++; }
        }
        return save(context.value, write, count, count > 0);
      },
    },
    applications: {
      pendingReview: () => options.enableMutationWorkflows ? read('applications.pendingReview', ['admin'], ({ snapshot }) =>
        ok(snapshot.applications.filter((a) => a.status === 'pending').map(applicationView))) : unsupported('applications.pendingReview', ['admin']),
      decide: async (applicationId, decision, reason, write) => {
        if (!options.enableMutationWorkflows) return unsupported('applications.decide', ['admin']);
        const context = await load('applications.decide', ['admin']); if (!context.ok) return context;
        if (!id(applicationId) || !['approved', 'rejected'].includes(decision) || typeof reason !== 'string' || (decision === 'rejected' && !reason.trim())) return invalid();
        const { snapshot, principal: p } = context.value;
        const application = snapshot.applications.find((a) => a.id === applicationId); if (!application) return missing();
        if (application.status !== 'pending') return failure('invalid-state', 'This application has already been decided or is unavailable for review.');
        // Only the accepted explicit owner relationship is evidence. Neither an
        // equal application ID nor email establishes applicant authentication.
        const account = snapshot.users.find((u) => u.id === application.ownerId);
        if (!account || snapshot.applications.filter((a) => a.ownerId === application.ownerId && a.status === 'pending').length !== 1)
          return failure('unsupported', 'The applicant account relationship needs review.');
        if (account.role !== 'teacher' || account.status !== 'pending') return failure('unsupported', 'The applicant account transition needs an approved identity policy.');
        if (decision === 'rejected') return failure('unsupported', 'The account status after rejection needs an approved policy. Your reason has not been saved.');
        const notificationId = `application-approved:${application.id}`;
        if (snapshot.notifications.some((n) => n.id === notificationId)) return failure('invalid-state', 'The application notification needs review.');
        application.status = 'approved'; application.decisionReason = reason.trim(); application.decidedBy = p!.userId; application.decidedAt = Date.now();
        account.status = 'active';
        snapshot.notifications.push({ id: notificationId, recipientId: account.id, content: 'Your Teacher / Volunteer application has been approved. Email delivery is unavailable in this mock.',
          createdAt: application.decidedAt, readBy: [], relatedEntityId: application.id });
        return save(context.value, write, applicationView(application), true, JSON.stringify(['application', applicationId, decision, reason.trim()]));
      },
    },
    subscribe: (listener) => options.storage.subscribe(() => { try { listener(); } catch { /* Subscribers do not change persistence results. */ } }),
  };
}
