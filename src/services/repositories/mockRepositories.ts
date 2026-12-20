import {calculateOverallBand} from '../domain/overallBand';
import {validReport} from '../domain/reportReasons';
import {subjectiveParts,parsePracticeAnswers,readLocalPractice,buildPracticeReview,practiceReviewSnapshot,validMediaReference} from '../domain/subjectivePractice';
import {parseTargets} from '../domain/learningTargets';
import {isObjectiveSkill,estimatedListeningBand} from '../domain/objectivePractice';
import {getLocalMedia as getCoverMedia,mediaKind as coverMediaKind} from '../domain/questionMedia';
import { failure, type Commit, type DomainError, type DomainErrorCode, type DomainRepositories, type Principal, type Result, type WriteOptions } from '../domain/contracts';
import type { DomainSnapshot } from '../domain/schema';
import { isAuthorTest,validateTest,toQuestionBank,type AuthorAudit,type AuthorTest } from '../domain/questionAuthoring';
import { validateMediaForPublish } from '../domain/questionMedia';
import { isMockTestDraft,skillTitle,type MockTestDraft } from '../domain/mockTestDraft';
import type { AppRole } from '../../types/common';
import type {PostModerationAction} from '../../types/forum';
import type {ModerationArchiveItem,PostModerationResult} from '../domain/contracts';
import type { AppNotification } from '../../types/notification';
import { canReadForumPost, canReadForumVisibility, canSelectDraftVisibility, forumArchivedAt, FORUM_ARCHIVE_RETENTION_MS } from '../domain/forumPolicy';
import { id } from '../domain/snapshotValidation';
import { inspectSnapshot, serializeSnapshot } from '../storage/snapshotCodec';
import type { SnapshotPersistence } from '../storage/snapshotPersistence';
import { isRecord } from '../storage/localStorageService';
import { mergeAnswers, objectiveQuestions, resultHistoryId, scoreObjective } from './attemptWorkflow';
import { applyLifecycle, captureContent, lifecycleOf, mockReferenceCount, publishLifecycle } from './testLifecycle';
import {resolveActivity,partPracticeOptions,estimatedAcademicBand} from '../domain/partPractice';
import { readingCatalog, readingFilterMetadata, readingSections, readingSession } from './practiceSession';
import {summarizeReviews} from '../domain/historyAnalytics';
import { isAvatarDataUrl } from '../domain/avatar';
import { managedAccountDetail, accountView, ownAccountView, applicationView, attemptView, contentSummary, gradeView, historyView, noteView, notificationView, postView, taskView } from './projections';
import {parseTeacherProfessionalProfile,teacherProfessionalProfile} from '../domain/teacherProfessionalProfile';

export type MockOperation = 'users.me' | 'users.managed' | 'users.managedDetail' | 'users.updateManagedProfile' | 'users.updateProfile' | 'users.setStatus' |
  'learning.notes' | 'learning.manageNote' | 'learning.plan' | 'learning.history' | 'learning.setTaskDone' | 'learning.targets' | 'learning.saveTargets' |
  'attempts.get' | 'attempts.catalog' | 'attempts.session' | 'attempts.start' | 'attempts.saveAnswers' | 'attempts.submit' | 'content.subjectiveParts' | 'content.published' | 'content.managed' | 'content.getAuthoring' | 'content.saveAuthoring' | 'content.saveMockDraft' | 'content.lifecycle' |
  'attempts.analysis' | 'forum.reports' | 'forum.reviewReport' | 'forum.moderationArchive' | 'forum.moderatePost' | 'forum.likeComment' | 'forum.manageOwn' | 'forum.managePractice' | 'forum.interact' | 'forum.list' | 'forum.get' | 'forum.comments' | 'forum.addComment' | 'forum.create' | 'forum.setVisibility' | 'grading.mine' | 'grading.forSubmission' | 'grading.gradePractice' | 'grading.reviseOwnGrade' |
  'notifications.mine' | 'notifications.markRead' | 'notifications.markAllRead' | 'applications.pendingReview' | 'applications.managed' | 'applications.decide';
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
  function moderationView(snapshot:DomainSnapshot){
    return snapshot.forumReports.map(r=>{const post=snapshot.forumPosts.find(p=>p.id===r.postId&&p.visibility==='PUBLIC'&&(p.status==='published'||forumArchivedAt(p)!==undefined));return {id:r.id,reason:post?r.reason:'Content unavailable',status:r.status,createdAt:r.createdAt,...(post?{postId:post.id,title:post.title,body:post.body,imageRefs:post.imageRefs?[...post.imageRefs]:undefined,detail:r.detail}:{}),canHide:post?.status==='published'};});
  }
  function archiveView(snapshot:DomainSnapshot,adminId:string):ModerationArchiveItem[]{
    const now=Date.now();return snapshot.forumPosts.flatMap(post=>{
      const removedAt=forumArchivedAt(post,now);if(removedAt===undefined||!['PUBLIC','PRIVATE'].includes(post.visibility)||!canReadForumVisibility('admin',adminId,post.authorId,post.visibility))return [];
      const status=post.status as 'hidden'|'deleted',reason=post.moderation?.action===(status==='hidden'?'hide':'delete')?post.moderation.reason:undefined;
      return [{postId:post.id,title:post.title,body:post.body,imageRefs:post.imageRefs?[...post.imageRefs]:undefined,authorName:post.authorName??snapshot.users.find(u=>u.id===post.authorId)?.name,visibility:post.visibility as 'PUBLIC'|'PRIVATE',status,removedAt,expiresAt:removedAt+FORUM_ARCHIVE_RETENTION_MS,reason}];
    }).sort((a,b)=>b.removedAt-a.removedAt);
  }
  // Keep linked submission, grade, and history intact. Public visibility is controlled
  // by the post's state. The notification and report resolution share one CAS.
  function applyPostModeration(snapshot:DomainSnapshot,post:DomainSnapshot['forumPosts'][number],actorId:string,action:PostModerationAction,reason:string):PostModerationResult{
    const now=Date.now();
    post.moderation={action,reason,actorId,at:now};post.updatedAt=now;
    if(action==='hide')post.status='hidden';else if(action==='delete')post.status='deleted';
    for(const report of snapshot.forumReports)if(report.postId===post.id&&report.status==='open'){report.status='resolved';report.updatedAt=now;}
    const author=snapshot.users.find(u=>u.id===post.authorId);
    if(author)snapshot.notifications.push({id:'notification:'+crypto.randomUUID(),recipientId:author.id,content:action==='warn'?'A moderator issued a warning for your post: '+post.title+'. Reason: '+reason:'Your post was '+(action==='hide'?'hidden':'deleted')+' by a moderator: '+post.title+'. Reason: '+reason,createdAt:now,updatedAt:now,readBy:[],...(action==='warn'&&post.status==='published'?{relatedRoute:'/workspace/'+author.role+'/forum?post='+encodeURIComponent(post.id),relatedEntityId:post.id}:{})});
    return {postId:post.id,status:post.status as PostModerationResult['status']};
  }
  function commentView(snapshot:DomainSnapshot,c:DomainSnapshot['forumComments'][number],p:Principal|null){const reactions=new Set(c.reactionUserIds??[]);return {id:c.id,authorName:snapshot.users.find(u=>u.id===c.authorId)?.name??'Unknown author',body:c.body,parentId:c.parentId,createdAt:c.createdAt,reactionCount:reactions.size,viewerLiked:!!p&&reactions.has(p.userId)};}
  function ownedPractice(snapshot:DomainSnapshot,post:DomainSnapshot['forumPosts'][number],p:Principal|null){
    if(!p||p.role!=='student'||post.authorId!==p.userId||post.ownerId!==p.userId||post.status!=='published'||!post.submissionId||!post.visibility||snapshot.users.find(u=>u.id===p.userId)?.status!=='active')return;
    const linked=snapshot.submissions.filter(s=>s.relatedForumPostId===post.id);
    if(linked.length!==1)return;const submission=linked[0];
    if(submission.id!==post.submissionId||submission.ownerId!==p.userId||submission.studentId!==p.userId||submission.visibility!==post.visibility||!['posted','graded'].includes(submission.status)||snapshot.forumPosts.some(x=>x.id!==post.id&&x.submissionId===submission.id)||snapshot.forumReports.some(r=>r.postId===post.id&&r.status==='open'))return;
    if(submission.skill!=='Writing'&&submission.skill!=='Speaking')return;
    const answers=readLocalPractice(submission.content);if(!answers)return;
    // Old local posts have no stored prompts; hydrate from the still-published original section when available.
    const original=submission.taskId?subjectiveParts(snapshot,submission.skill).find(x=>x.id===submission.taskId):undefined;
    return {submission,answers:answers.map(a=>({...a,prompt:a.prompt??original?.questions.find(q=>q.id===a.questionId)?.prompt}))};
  }
  function linkedPractice(snapshot:DomainSnapshot,post:DomainSnapshot['forumPosts'][number]){
    const links=snapshot.submissions.filter(s=>s.id===post.submissionId||s.relatedForumPostId===post.id);
    if(links.length!==1)return;const s=links[0];
    if((post.submissionId&&s.id!==post.submissionId)||(s.relatedForumPostId&&s.relatedForumPostId!==post.id)||s.studentId!==post.authorId||s.ownerId!==post.authorId||post.ownerId!==post.authorId||s.visibility!==post.visibility||!['posted','graded'].includes(s.status)||!['Writing','Speaking'].includes(s.skill)||(post.skill&&post.skill!==s.skill)||snapshot.forumPosts.some(x=>x.id!==post.id&&x.submissionId===s.id))return;
    return {submission:s,review:buildPracticeReview(snapshot,s)};
  }
  function canAssessForumPost(snapshot:DomainSnapshot,post:DomainSnapshot['forumPosts'][number],p:Principal|null){
    return !!(p?.role==='teacher'&&post.visibility==='PUBLIC'&&post.status==='published'&&post.ownerId===post.authorId&&snapshot.users.some(u=>u.id===post.authorId&&u.role==='student')&&snapshot.users.some(u=>u.id===p.userId&&u.status==='active')&&canReadForumPost(p.role,p.userId,post)&&!snapshot.forumReports.some(r=>r.postId===post.id&&r.status==='open'));
  }
  function canGradeStandalonePost(snapshot:DomainSnapshot,post:DomainSnapshot['forumPosts'][number]){
    return !post.submissionId&&!snapshot.submissions.some(s=>s.relatedForumPostId===post.id)&&(!post.skill||post.skill==='Writing'||post.skill==='Speaking');
  }
  function reviewable(snapshot:DomainSnapshot,post:DomainSnapshot['forumPosts'][number],p:Principal|null){
    if(!canAssessForumPost(snapshot,post,p))return false;
    const linked=linkedPractice(snapshot,post);
    return linked?linked.submission.status==='posted'&&!snapshot.grading.some(g=>g.submissionId===linked.submission.id):canGradeStandalonePost(snapshot,post);
  }
  function isForumAssessment(s:DomainSnapshot['submissions'][number]){return s.id.startsWith('forum-grade:')&&!s.taskId&&s.content===undefined;}
  async function verifiedImages(refs:unknown):Promise<boolean>{
    if(!Array.isArray(refs)||refs.length>4||new Set(refs).size!==refs.length||!refs.every(validMediaReference))return false;
    try{for(const ref of refs){const media=await getCoverMedia(ref);if(!media||coverMediaKind(media.mime)!=='image'||!(media.bytes instanceof Blob)||media.bytes.size<1||media.bytes.size>5*1024*1024)return false;}return true;}catch{return false;}
  }
  function feedView(snapshot:DomainSnapshot,post:DomainSnapshot['forumPosts'][number],p:Principal|null){
   const view=postView(post),visible=canReadForumPost(p?.role??'guest',p?.userId??null,post),linked=visible?linkedPractice(snapshot,post):undefined;
   const submission=post.submissionId?snapshot.submissions.find(s=>s.id===post.submissionId&&s.studentId===post.authorId&&canReadForumVisibility(p?.role??'guest',p?.userId??null,s.studentId,s.visibility)):undefined;
   const own=ownedPractice(snapshot,post,p),grade=linked&&snapshot.grading.find(g=>g.submissionId===linked.submission.id&&(p?.userId===post.authorId||p?.userId===g.teacherId));
   return {...view,...(own?{practiceOwner:{visibility:post.visibility!,canDelete:own.submission.status==='posted',...(own.submission.status==='posted'&&own.submission.skill==='Writing'&&own.answers.every(a=>typeof a.text==='string'&&typeof a.prompt==='string')?{editableAnswers:own.answers}: {})}}:{}), authorName:view.authorName??snapshot.users.find(u=>u.id===post.authorId)?.name,viewerLiked:!!p&&!!post.reactionUserIds?.includes(p.userId),...(parsePracticeAnswers(submission?.content).length?{practiceAnswers:parsePracticeAnswers(submission?.content)}:{}),...(linked?.review?{practiceReview:linked.review}:{}),...(linked?{assessmentSkill:linked.submission.skill}:{}),...(linked&&isForumAssessment(linked.submission)?{forumAssessment:true}:{}),...(reviewable(snapshot,post,p)?{reviewable:true}:{}),...(linked&&grade&&linked.submission.status==='graded'&&p&&p.userId===grade.teacherId&&p.userId===grade.ownerId&&canAssessForumPost(snapshot,post,p)?{gradeEditable:true}:{}),...(grade?{practiceGrade:{bandScore:grade.bandScore,feedback:grade.feedback,rubricScores:grade.rubricScores,teacherName:snapshot.users.find(u=>u.id===grade.teacherId)?.name??'Teacher'}}:{}),graded:!!(linked?.submission??submission)&&(linked?.submission??submission)?.status==='graded'&&snapshot.grading.some(g=>g.submissionId===(linked?.submission??submission)?.id)};
  }
  function historyLink(snapshot:DomainSnapshot,h:DomainSnapshot['practiceHistory'][number]){
    if(!['Writing','Speaking'].includes(h.skill))return historyView(h);
    const matches=snapshot.submissions.filter(s=>s.studentId===h.userId&&s.ownerId===h.ownerId&&(h.submissionId?s.id===h.submissionId:s.title===h.title&&s.createdAt===h.timestamp&&s.skill===h.skill));
    const s=matches.length===1&&['posted','graded'].includes(matches[0].status)?matches[0]:undefined;const post=s?.relatedForumPostId?snapshot.forumPosts.find(p=>p.id===s.relatedForumPostId&&p.submissionId===s.id&&p.authorId===h.userId&&p.ownerId===h.ownerId&&p.status==='published'&&p.visibility===s.visibility):undefined;const grade=s&&snapshot.grading.find(g=>g.submissionId===s.id);return {...historyView({...h,...(s?{submissionId:s.id,exerciseId:s.taskId}:{}),...(grade?{score:grade.bandScore}:{})}),...(post?{submissionPostId:post.id}:{})};
  }
  return {
    users: {
      managed: () => read('users.managed', ['admin'], ({ snapshot }) => ok(snapshot.users.map(accountView))),
      managedDetail: (userId)=>read('users.managedDetail',['admin'],({snapshot})=>{
        if(!id(userId))return invalid();const u=snapshot.users.find(u=>u.id===userId&&['student','teacher'].includes(u.role));return u?ok(managedAccountDetail(snapshot,u)):missing();
      }),
      updateManagedProfile: async () => denied(),
      me: () => read('users.me', undefined, ({ snapshot, principal: p }) => {
        const user = snapshot.users.find((u) => u.id === p?.userId); return user ? ok(ownAccountView(user,snapshot)) : missing();
      }),
      updateProfile: async (input, write) => {
        const context = await load('users.updateProfile'); if (!context.ok) return context;
        const encoded = serializeSnapshot(input); if (!encoded.ok) return invalid();
        const parsed: unknown = JSON.parse(encoded.value);
        if (!isRecord(parsed) || typeof parsed.name !== 'string' || !parsed.name.trim() || Object.keys(parsed).some((key) => !['name', 'avatarDataUrl','professionalProfile'].includes(key))) return invalid();
        const avatar = parsed.avatarDataUrl;
        if (avatar !== undefined && avatar !== null && !isAvatarDataUrl(avatar)) return invalid();
        const user = context.value.snapshot.users.find((u) => u.id === context.value.principal?.userId); if (!user) return missing();
        const name = parsed.name.trim();
        const professional=parsed.professionalProfile===undefined?undefined:parseTeacherProfessionalProfile(parsed.professionalProfile);
        if(parsed.professionalProfile!==undefined&&(user.role!=='teacher'||user.status!=='active'))return denied();
        if(professional===null)return invalid();
        const professionalChanged=!!professional&&JSON.stringify(professional)!==JSON.stringify(teacherProfessionalProfile(context.value.snapshot,user));
        if(professional&&professionalChanged)user.profile={...user.profile,details:{...user.profile?.details,bandupProfessionalProfile:{...professional}}};
        const dirty = professionalChanged || user.name !== name || (avatar !== undefined && (avatar === null ? user.profile?.avatarDataUrl !== undefined : user.profile?.avatarDataUrl !== avatar));
        user.name = name;
        if (avatar === null) { if (user.profile) delete user.profile.avatarDataUrl; }
        else if (avatar !== undefined) user.profile = { ...user.profile, avatarDataUrl: avatar };
        return save(context.value, write, ownAccountView(user,context.value.snapshot), dirty);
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
      targets:()=>read('learning.targets',['student'],({snapshot,principal:p})=>{const actor=snapshot.users.find(u=>u.id===p?.userId);return actor?ok(parseTargets(actor.profile?.details?.bandupLearningTargets)??{bands:{},examDate:''}):missing();}),
      saveTargets:async(input,write)=>{const context=await load('learning.saveTargets',['student']);if(!context.ok)return context;const value=parseTargets(input);if(!value)return invalid();const actor=context.value.snapshot.users.find(u=>u.id===context.value.principal?.userId);if(!actor||actor.status!=='active')return denied();actor.profile={...actor.profile,details:{...actor.profile?.details,bandupLearningTargets:{bands:{...value.bands},examDate:value.examDate}}};return save(context.value,write,value,true,JSON.stringify(['learning.targets',value]));},
      notes: () => read('learning.notes', ['student'], ({ snapshot, principal: p }) => ok(snapshot.notes.filter((n) => n.ownerId === p?.userId).map(noteView))),
      manageNote:async(input,write)=>{
        if(!options.enableMutationWorkflows)return notSupported();
        const context=await load('learning.manageNote',['student']);if(!context.ok)return context;
        const {snapshot,principal:p}=context.value;
        if(!p||snapshot.users.find(u=>u.id===p.userId)?.status!=='active')return denied();
        if(!input||!['create','edit','delete'].includes(input.kind))return invalid();
        const existing=input.kind!=='create'?snapshot.notes.find(n=>n.id===input.id&&n.ownerId===p.userId):undefined;
        if(input.kind!=='create'&&!existing)return missing();
        if(input.kind==='delete'){snapshot.notes=snapshot.notes.filter(n=>n!==existing);return save(context.value,write,noteView(existing!),true,JSON.stringify(['learning.manageNote',input]));}
        const n=input.note;
        if(!n||!['Vocabulary','Grammar','Mistake','Other'].includes(n.type)||typeof n.heading!=='string'||!n.heading.trim()||n.heading.length>160||typeof n.meaning!=='string'||!n.meaning.trim()||n.meaning.length>4000||n.example!==undefined&&(typeof n.example!=='string'||n.example.length>3000)||n.source!==undefined&&(typeof n.source!=='string'||n.source.length>300))return invalid();
        let reference=existing?.reference;
        if(input.kind==='create'&&n.reference){
          const r=n.reference;
          if(!['Listening','Reading','Writing','Speaking'].includes(r.kind)||typeof r.title!=='string'||!r.title.trim()||r.title.length>300||typeof r.quote!=='string'||!r.quote.trim()||r.quote.length>4000)return invalid();
          if(r.token!==undefined&&(typeof r.token!=='string'||r.token.length>300))return invalid();
          if((r.kind==='Reading'||r.kind==='Listening')&&r.token&&!snapshot.attempts.some(a=>a.id===r.token&&a.ownerId===p.userId&&a.skill===r.kind))return denied();
          reference={kind:r.kind,title:r.title,quote:r.quote,...(r.token?{token:r.token}:{})};
        }
        const note={id:existing?.id??'note:'+crypto.randomUUID(),ownerId:p.userId,type:n.type,heading:n.heading.trim(),meaning:n.meaning.trim(),example:n.example?.trim()||undefined,source:n.source?.trim()||undefined,dateLabel:new Date().toLocaleDateString('en-US',{month:'short',day:'numeric'}),reference};
        if(existing)snapshot.notes=snapshot.notes.map(v=>v===existing?note:v);else snapshot.notes.unshift(note);
        return save(context.value,write,noteView(note),true,JSON.stringify(['learning.manageNote',input]));
      },
      plan: () => read('learning.plan', ['student'], ({ snapshot, principal: p }) => ok(Object.fromEntries(Object.entries(snapshot.studyPlan).flatMap(([day, tasks]) => {
        const owned = tasks.filter((t) => t.ownerId === p?.userId).map(taskView); return owned.length ? [[day, owned]] : [];
      })))),
      history: () => read('learning.history', ['student'], ({ snapshot, principal: p }) => ok(snapshot.practiceHistory.filter((h) => h.ownerId === p?.userId).map(h=>historyLink(snapshot,h)))),
      setTaskDone: async (taskId, done, write) => {
        const context = await load('learning.setTaskDone', ['student']); if (!context.ok) return context;
        if (!id(taskId) || typeof done !== 'boolean') return invalid();
        const task = Object.values(context.value.snapshot.studyPlan).flat().find((t) => t.id === taskId && t.ownerId === context.value.principal?.userId);
        if (!task) return missing();
        const dirty = task.done !== done; task.done = done; return save(context.value, write, taskView(task), dirty);
      },
    },
    attempts: {
      analysis:(skill)=>read('attempts.analysis',['student'],({snapshot,principal:p})=>{if(!p||!['Reading','Listening'].includes(skill))return invalid();const reviews=snapshot.attempts.filter(a=>a.ownerId===p.userId&&a.userId===p.userId&&a.skill===skill&&a.status==='completed').map(a=>{const result=readingSession(snapshot,a);return result.ok?result.value.review:undefined;});return ok(summarizeReviews(reviews,skill));}),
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
        const target=typeof setId==='string'?resolveActivity(setId):undefined;if(!target||!id(target.testId)||(target.partId!==undefined&&!id(target.partId)))return invalid();
        const { snapshot, principal: p } = context.value;
        const revision = writeOptions(write, snapshot); if (!revision.ok) return revision;
        const set = snapshot.questionBank.find(q => q.id === target.testId); if (!set) return missing();
        const part=target.partId?partPracticeOptions(set).find(x=>x.partId===target.partId):undefined;
        if(target.partId&&!part)return failure('not-ready','This individual Part is unavailable.');
        if(!isObjectiveSkill(set.skill))return notSupported();
        const skill=set.skill;
        const content = readingSections(set); if (!content.ok) return content;
        const intent = JSON.stringify([skill.toLowerCase()+'-start', setId]);
        const attemptId = 'practice:' + revision.value.operationId;
        const existingId = snapshot.attempts.find(a => a.id === attemptId);
        if (existingId) {
          if (existingId.ownerId !== p!.userId || existingId.questionSetId !== target.testId || existingId.partId!==target.partId || existingId.skill !== skill ||
              !readingSession(snapshot, existingId).ok) return changed();
          return save(context.value, revision.value, attemptView(existingId), false, intent);
        }
        const open = snapshot.attempts.filter(a => a.ownerId === p!.userId && a.questionSetId === target.testId && a.partId===target.partId && a.status === 'in_progress' && a.remainingSeconds === undefined);
        if (open.length > 1) return failure('conflict', 'More than one saved activity exists. Select the attempt you want to resume.');
        if (open.length === 1) {
          if (!readingSession(snapshot, open[0]).ok) return notSupported();
          return save(context.value, revision.value, attemptView(open[0]), false, intent);
        }
        const captured=captureContent(set);if(!captured)return failure('not-ready','Practice content is unavailable.');
        const selectedSections=target.partId?captured.sections.filter(s=>s.id===target.partId):captured.sections;
        if(!selectedSections.length||(target.partId&&selectedSections.length!==1))return failure('not-ready','The selected Part is unavailable.');
        const now = Date.now();
        const attempt = { id: attemptId, ownerId: p!.userId, userId: p!.userId, questionSetId: target.testId, ...(target.partId?{partId:target.partId}:{}), skill,
          status: 'in_progress' as const, stage: skill, startedAt: now, createdAt: now, updatedAt: now, answers: [], flaggedQuestionIds: [], readingReviewSnapshot:{title:part?.title??captured.title,sections:selectedSections} };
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
      submit: async (attemptId, write, answers) => {
        if (!options.enableAttemptWorkflows) return unsupported('attempts.submit', ['student'], { collection: 'attempts', id: attemptId });
        const context = await load('attempts.submit', ['student']); if (!context.ok) return context;
        if (!id(attemptId)) return invalid();
        const { snapshot, principal: p } = context.value;
        const index = snapshot.attempts.findIndex((a) => a.id === attemptId && a.ownerId === p?.userId);
        if (index < 0) return missing();
        const attempt = snapshot.attempts[index];
        const historyId = resultHistoryId(attemptId);
        const history = snapshot.practiceHistory.find((h) => h.id === historyId);
        if(answers!==undefined){const checkedAnswers=serializeSnapshot(answers);if(!checkedAnswers.ok)return invalid();}
        const intent = JSON.stringify(answers===undefined?['attempt-submit',attemptId]:['attempt-submit',attemptId,answers]);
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
        if(answers!==undefined){const merged=mergeAnswers(attempt,questions.value,answers);if(!merged.ok)return merged;attempt.answers=merged.value;}
        const result = scoreObjective(questions.value, attempt.answers); if (!result.ok) return result;
        if(attempt.skill==='Reading'&&!attempt.partId&&questions.value.length===40&&typeof result.value.correct==='number')result.value.band=estimatedAcademicBand(result.value.correct);
        if(attempt.skill==='Listening'&&!attempt.partId&&questions.value.length===40&&typeof result.value.correct==='number')result.value.band=estimatedListeningBand(result.value.correct);
        const content = snapshot.questionBank.find((q) => q.id === attempt.questionSetId)!;
        const submittedAt = Math.max(Date.now(), attempt.startedAt, attempt.updatedAt ?? 0);
        const finalized = { ...attempt, status: 'completed' as const, stage: 'Completed' as const,
          submittedAt, updatedAt: submittedAt, result: result.value,
          ...((attempt.skill==='Reading'||attempt.skill==='Listening') && content.sections ? {readingReviewSnapshot:attempt.readingReviewSnapshot??captureContent(content)!} : {}) };
        snapshot.attempts[index] = finalized;
        snapshot.practiceHistory.unshift({ id: historyId, ownerId: attempt.ownerId, userId: attempt.userId,
          title: finalized.readingReviewSnapshot?.title??content.title, skill: attempt.skill, timestamp: submittedAt, score: result.value.score });
        return save(context.value, revision.value, attemptView(finalized), true, intent);
      },
    },
    content: { managed: () => read('content.managed', ['admin'], ({ snapshot }) => ok(snapshot.questionBank.map(q => ({ ...contentSummary(q), ...(q.authoring?{sectionNumbers:q.authoring.test.sections.map(s=>s.part_number)}:q.sections?.length?{sectionNumbers:q.sections.map((_,i)=>i+1)}:{}), lifecycle:lifecycleOf(q), attemptCount:snapshot.attempts.filter(a=>a.questionSetId===q.id).length, mockReferences:mockReferenceCount(snapshot,q.id), ...(q.authoring ? { authoringAvailable: true } : {}), ...(q.status === 'Draft' && q.skill === 'Mock Test' && q.mockDefinition ? { mockDraft: {id:q.id,title:q.title,components:q.mockDefinition.components} } : {}), ...(isObjectiveSkill(q.skill) ? { readingReady: readingSections(q).ok } : {}) })))),
      lifecycle: async (input,write) => {
        const context=await load('content.lifecycle',['admin']);if(!context.ok)return context;
        if(!options.enableMutationWorkflows)return notSupported();
        const actor=context.value.principal;
        if(!actor||context.value.snapshot.users.find(u=>u.id===actor.userId)?.status!=='active')return denied();
        const checked=writeOptions(write,context.value.snapshot);if(!checked.ok)return checked;
        const encoded=serializeSnapshot(input);if(!encoded.ok)return invalid();
        const request=JSON.parse(encoded.value);
        if(request?.kind==='minor'&&request.test?.coverRef&&request.test.coverRef!==context.value.snapshot.questionBank.find(q=>q.id===request.id)?.authoring?.test.coverRef){
          try{const asset=await getCoverMedia(request.test.coverRef);if(!asset||coverMediaKind(asset.mime)!=='image')return failure('validation','Cover image is missing or invalid.');}catch{return failure('validation','Cover image could not be verified.');}
        }
        const outcome=applyLifecycle(context.value.snapshot,request,actor.userId,Date.now(),()=>crypto.randomUUID());
        if(!outcome.ok)return outcome;
        return save(context.value,write,outcome.value,true,JSON.stringify(['test-lifecycle',JSON.parse(encoded.value)]));
      },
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
        if(previous?.lifecycle?.parentId&&previous.authoring?.test.skill!==parsed.skill)return failure('validation','A new version must retain the original skill.');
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
        const lifecycle=publishLifecycle(snapshot,previous,row,actor.userId,now);if(!lifecycle.ok)return lifecycle;
        snapshot.questionBank = previous ? snapshot.questionBank.map(q => q.id === row.id ? row : q) : [...snapshot.questionBank,row];
        return save(context.value,write,test,true,JSON.stringify(['question-authoring',parsed,publish]));
      },
      subjectiveParts: (skill) => read('content.subjectiveParts',undefined,({snapshot})=>skill==='Writing'||skill==='Speaking'?ok(subjectiveParts(snapshot,skill)):invalid(),true),
      published: () => read('content.published', undefined,
      ({ snapshot }) => ok(snapshot.questionBank.filter((q) => q.status === 'Published').flatMap(q => {
        const summary = contentSummary(q);
        if (!options.enableAttemptWorkflows || !isObjectiveSkill(q.skill)) return [summary];
        const sections = readingSections(q);
        if(!sections.ok)return [{...summary,readingReady:false}];
        const full={...summary,readingReady:true,...readingFilterMetadata(sections.value)};
        return [...(q.authoring?.test.standalonePart!==undefined?[]:[full]),...partPracticeOptions(q).flatMap(p=>{const selected=sections.value.filter(s=>s.id===p.partId);return selected.length?[{...summary,id:p.id,title:p.title,readingReady:true,...readingFilterMetadata(selected)}]:[];})];
      })), true) },
      forum: {
      likeComment:async(postId,commentId,liked,write)=>{if(!options.enableMutationWorkflows)return notSupported();const context=await load('forum.likeComment',['student','teacher']);if(!context.ok)return context;const {snapshot,principal:p}=context.value;if(!p||snapshot.users.find(u=>u.id===p.userId)?.status!=='active')return denied();if(!id(postId)||!id(commentId)||typeof liked!=='boolean')return invalid();const post=snapshot.forumPosts.find(x=>x.id===postId&&canReadForumPost(p.role,p.userId,x));if(!post)return missing();const c=snapshot.forumComments.find(x=>x.id===commentId&&x.postId===postId&&!x.hidden);if(!c||c.parentId&&!snapshot.forumComments.some(x=>x.id===c.parentId&&x.postId===postId&&!x.hidden&&!x.parentId))return missing();const ids=new Set(c.reactionUserIds??[]),dirty=ids.has(p.userId)!==liked;if(dirty){if(liked)ids.add(p.userId);else ids.delete(p.userId);c.reactionUserIds=[...ids];}return save(context.value,write,commentView(snapshot,c,p),dirty,JSON.stringify(['forum.likeComment',postId,commentId,liked]));},
      managePractice:async(postId,input,write)=>{
        if(!options.enableMutationWorkflows)return notSupported();const context=await load('forum.managePractice',['student']);if(!context.ok)return context;
        const {snapshot,principal:p}=context.value;if(!p||!id(postId)||!input||!['edit','metadata','visibility','delete'].includes(input.kind))return invalid();
        const post=snapshot.forumPosts.find(x=>x.id===postId&&x.authorId===p.userId);if(!post)return missing();
        const own=ownedPractice(snapshot,post,p);if(!own)return failure('unsupported','This linked practice submission is not editable.');
        const {submission,answers}=own;
        if(input.kind==='delete'){if(submission.status==='graded')return failure('unsupported','A graded submission must retain its assessment.');post.status='deleted';submission.status='deleted';}
        else if(input.kind==='metadata'){const title=input.title?.trim(),tags=Array.isArray(input.tags)?[...new Set(input.tags.map(t=>typeof t==='string'?t.trim():''))].filter(Boolean):undefined;if(!title||title.length>160||!tags||tags.length>8||tags.some(t=>t.length>40))return invalid();post.title=title;post.tags=tags;}
        else if(input.kind==='visibility'){if(!['PUBLIC','PRIVATE'].includes(input.visibility))return invalid();post.visibility=input.visibility;submission.visibility=input.visibility;}
        else{
          if(input.kind!=='edit'||submission.status!=='posted'||submission.skill!=='Writing'||!Array.isArray(input.answers)||input.answers.length!==answers.length||answers.some(a=>typeof a.prompt!=='string'||typeof a.text!=='string'))return invalid();
          const changed=[];for(const original of answers){const matches=input.answers.filter(a=>a?.questionId===original.questionId);if(matches.length!==1||typeof matches[0].text!=='string'||!matches[0].text.trim()||matches[0].text.length>10000)return invalid();changed.push({...original,text:matches[0].text.trim()});}
          if(input.visibility!==undefined){if(!['PUBLIC','PRIVATE'].includes(input.visibility))return invalid();post.visibility=input.visibility;submission.visibility=input.visibility;}
          if(input.title!==undefined){if(typeof input.title!=='string'||!input.title.trim()||input.title.trim().length>160)return invalid();post.title=input.title.trim();}
          if(input.tags!==undefined){if(!Array.isArray(input.tags)||input.tags.some(t=>typeof t!=='string'))return invalid();const tags=[...new Set(input.tags.map(t=>t.trim()).filter(Boolean))];if(tags.length>8||tags.some(t=>t.length>40))return invalid();post.tags=tags;}
          const body=changed.map(a=>a.prompt+'\n'+a.text).join('\n\n');if(body.length>12000)return failure('validation','Combined answers exceed 12,000 characters.');post.body=body;submission.content=JSON.stringify({...JSON.parse(submission.content??'{}'),kind:'bandup-local-practice',answers:changed});
        }
        post.updatedAt=Date.now();submission.updatedAt=post.updatedAt;
        return save(context.value,write,feedView(snapshot,post,p),true,JSON.stringify(['forum.managePractice',postId,input]));
      },
      manageOwn:async(postId,input,write)=>{if(!options.enableMutationWorkflows)return notSupported();const context=await load('forum.manageOwn',['student','teacher']);if(!context.ok)return context;const {snapshot,principal:p}=context.value;if(!p||snapshot.users.find(u=>u.id===p.userId)?.status!=='active')return denied();if(!id(postId)||!input||!['edit','visibility','delete'].includes(input.kind))return invalid();const post=snapshot.forumPosts.find(x=>x.id===postId&&x.authorId===p.userId&&x.ownerId===p.userId&&x.status==='published');if(!post)return missing();const assessment=linkedPractice(snapshot,post)?.submission;const forumAssessment=assessment&&isForumAssessment(assessment)?assessment:undefined;if((post.submissionId||snapshot.submissions.some(s=>s.relatedForumPostId===postId))&&!forumAssessment)return failure('unsupported','Linked assessment posts cannot be edited or deleted here.');if(forumAssessment&&input.kind==='edit')return failure('unsupported','Graded content is retained; you can change its audience or delete the discussion.');let dirty=false;if(input.kind==='delete'){post.status='deleted';dirty=true;}else if(input.kind==='visibility'){if(!['PUBLIC','PRIVATE'].includes(input.visibility))return invalid();if(snapshot.forumReports.some(r=>r.postId===postId&&r.status==='open'))return failure('unsupported','A reported post cannot be edited until review is complete.');dirty=post.visibility!==input.visibility;post.visibility=input.visibility;}else{if(snapshot.forumReports.some(r=>r.postId===postId&&r.status==='open'))return failure('unsupported','A reported post cannot be edited until review is complete.');if(typeof input.title!=='string'||typeof input.body!=='string'||!Array.isArray(input.tags)||input.tags.some(t=>typeof t!=='string'))return invalid();const title=input.title.trim(),body=input.body.trim(),tags=[...new Set(input.tags.map(t=>t.trim()).filter(Boolean))];if(input.imageRefs!==undefined&&!await verifiedImages(input.imageRefs))return failure('validation','Choose up to four valid local images.');if(!title||title.length>160||!body||body.length>12000||tags.length>8||tags.some(t=>t.length>40))return invalid();dirty=title!==post.title||body!==post.body||JSON.stringify(tags)!==JSON.stringify(post.tags)||(input.imageRefs!==undefined&&JSON.stringify(input.imageRefs)!==JSON.stringify(post.imageRefs??[]));if(dirty){post.title=title;post.body=body;post.tags=tags;if(input.imageRefs!==undefined)post.imageRefs=[...input.imageRefs];}}if(dirty){post.updatedAt=Date.now();if(forumAssessment){forumAssessment.updatedAt=post.updatedAt;forumAssessment.visibility=post.visibility;if(input.kind==='delete')forumAssessment.status='deleted';}}return save(context.value,write,feedView(snapshot,post,p),dirty,JSON.stringify(['forum.manageOwn',postId,input]));},
      reports:()=>read('forum.reports',['admin'],({snapshot})=>ok(moderationView(snapshot))),
      moderationArchive:()=>read('forum.moderationArchive',['admin'],({snapshot,principal:p})=>p&&snapshot.users.some(u=>u.id===p.userId&&u.status==='active')?ok(archiveView(snapshot,p.userId)):denied()),
      moderatePost:async(postId,input,write)=>{
        if(!options.enableMutationWorkflows)return notSupported();
        const context=await load('forum.moderatePost',['admin']);if(!context.ok)return context;
        const {snapshot,principal:p}=context.value;
        if(!p||!snapshot.users.some(u=>u.id===p.userId&&u.status==='active'))return denied();
        if(!id(postId)||!input||!['warn','hide','delete'].includes(input.action)||typeof input.reason!=='string'||!input.reason.trim()||input.reason.trim().length>1000)return invalid();
        const post=snapshot.forumPosts.find(x=>x.id===postId&&['PUBLIC','PRIVATE'].includes(x.visibility)&&canReadForumVisibility(p.role,p.userId,x.authorId,x.visibility));
        if(!post||!(post.status==='published'||(post.status==='hidden'&&input.action==='delete'&&forumArchivedAt(post)!==undefined)))return missing();
        const result=applyPostModeration(snapshot,post,p.userId,input.action,input.reason.trim());
        return save(context.value,write,result,true,JSON.stringify(['forum.moderatePost',postId,input]));
      },
      reviewReport:async(reportId,decision,write)=>{
        if(!options.enableMutationWorkflows)return notSupported();const context=await load('forum.reviewReport',['admin']);if(!context.ok)return context;
        const {snapshot,principal:p}=context.value;if(!p||!snapshot.users.some(u=>u.id===p.userId&&u.status==='active'))return denied();
        if(!id(reportId)||!['dismiss','hide'].includes(decision))return invalid();
        const report=snapshot.forumReports.find(r=>r.id===reportId);if(!report)return missing();
        if(report.status!=='open')return failure('conflict','This report has already been reviewed.');
        if(decision==='dismiss'){report.status='dismissed';report.updatedAt=Date.now();}
        else{const post=snapshot.forumPosts.find(x=>x.id===report.postId&&x.visibility==='PUBLIC'&&x.status==='published');if(!post)return missing();applyPostModeration(snapshot,post,p.userId,'hide',(report.reason+(report.detail?': '+report.detail:'')).slice(0,1000));}
        return save(context.value,write,moderationView(snapshot),true,JSON.stringify(['forum.reviewReport',reportId,decision]));
      },
      interact:async(postId,input,write)=>{if(!options.enableMutationWorkflows)return notSupported();const context=await load('forum.interact',['student','teacher']);if(!context.ok)return context;const {snapshot,principal:p}=context.value;if(!p||snapshot.users.find(u=>u.id===p.userId)?.status!=='active')return denied();if(!id(postId)||!input||!['like','share','report'].includes(input.kind)||(input.kind==='like'&&typeof input.liked!=='boolean'))return invalid();const post=snapshot.forumPosts.find(x=>x.id===postId&&canReadForumPost(p.role,p.userId,x));if(!post)return missing();let dirty=false;if(input.kind==='like'){const ids=new Set(post.reactionUserIds??[]);const old=ids.has(p.userId);if(old!==input.liked){const base=Math.max(0,(post.reactionCount??0)-ids.size);if(input.liked)ids.add(p.userId);else ids.delete(p.userId);post.reactionUserIds=[...ids];post.reactionCount=base+ids.size;dirty=true;}}else if(input.kind==='share'){if(post.visibility!=='PUBLIC')return denied();post.shareCount=(post.shareCount??0)+1;dirty=true;}else {if(post.visibility!=='PUBLIC'||post.authorId===p.userId)return denied();if(!validReport(input.reason,input.detail??''))return failure('validation','Select a report reason and describe Other reports.');if(!snapshot.forumReports.some(r=>r.postId===postId&&r.reporterId===p.userId&&r.status==='open')){const now=Date.now();snapshot.forumReports.push({id:'report:'+crypto.randomUUID(),postId,reporterId:p.userId,reason:input.reason!,detail:(input.detail??'').trim(),status:'open',createdAt:now,updatedAt:now});dirty=true;}}return save(context.value,write,feedView(snapshot,post,p),dirty,JSON.stringify(['forum.interact',postId,input.kind,input.liked,input.reason,input.detail]));},
      comments:(postId)=>read('forum.comments',undefined,({snapshot,principal:p})=>{if(!id(postId))return invalid();const post=snapshot.forumPosts.find(x=>x.id===postId&&canReadForumPost(p?.role??'guest',p?.userId??null,x));if(!post)return missing();const rows=snapshot.forumComments.filter(c=>c.postId===postId&&!c.hidden);const roots=new Set(rows.filter(c=>!c.parentId).map(c=>c.id));return ok(rows.filter(c=>!c.parentId||roots.has(c.parentId)).sort((a,b)=>(a.createdAt??0)-(b.createdAt??0)).map(c=>commentView(snapshot,c,p)));},true),
      addComment:async(postId,input,write)=>{if(!options.enableMutationWorkflows)return notSupported();const context=await load('forum.addComment',['student','teacher']);if(!context.ok)return context;const {snapshot,principal:p}=context.value;if(!p)return denied();const actor=snapshot.users.find(u=>u.id===p.userId);if(!actor||actor.status!=='active')return denied();if(!id(postId)||!input||typeof input.body!=='string'||!input.body.trim()||input.body.trim().length>2000||(input.parentId!=null&&!id(input.parentId)))return invalid();const post=snapshot.forumPosts.find(x=>x.id===postId&&canReadForumPost(p.role,p.userId,x));if(!post)return missing();if(input.parentId&&!snapshot.forumComments.some(c=>c.id===input.parentId&&c.postId===postId&&!c.hidden&&!c.parentId))return failure('validation','The selected reply target is unavailable.');const now=Date.now();const comment={id:'comment:'+crypto.randomUUID(),postId,authorId:p.userId,body:input.body.trim(),parentId:input.parentId??null,createdAt:now,updatedAt:now};snapshot.forumComments.push(comment);post.commentCount=snapshot.forumComments.filter(c=>c.postId===postId&&!c.hidden).length;return save(context.value,write,{id:comment.id,authorName:actor.name,body:comment.body,parentId:comment.parentId,createdAt:now},true,JSON.stringify(['forum.comment',postId,comment.body,comment.parentId]));},
      list: () => read('forum.list', undefined, ({ snapshot, principal: p }) => ok(snapshot.forumPosts
        .filter((post) => canReadForumPost(p?.role ?? 'guest', p?.userId ?? null, post)).map(post=>feedView(snapshot,post,p))), true),
      get: (postId) => read('forum.get', undefined, ({ snapshot, principal: p }) => {
        if (!id(postId)) return invalid();
        const post = snapshot.forumPosts.find((row) => row.id === postId && canReadForumPost(p?.role ?? 'guest', p?.userId ?? null, row));
        return post ? ok(feedView(snapshot,post,p)) : missing();
      }, true),
      create: async (input, write) => {
        if(!options.enableMutationWorkflows)return notSupported();
        const context=await load('forum.create',['student','teacher']);if(!context.ok)return context;
        const {snapshot,principal:p}=context.value;if(!p)return denied();
        const actor=snapshot.users.find(u=>u.id===p.userId);if(!actor||actor.status!=='active')return denied();
        if(!input||typeof input.title!=='string'||typeof input.body!=='string'||!['Writing','Speaking','Other'].includes(input.skill)||!['PUBLIC','PRIVATE'].includes(input.visibility)||!Array.isArray(input.tags)||input.tags.some(t=>typeof t!=='string'))return invalid();
        const title=input.title.trim(),body=input.body.trim(),tags=[...new Set(input.tags.map(t=>t.trim()).filter(Boolean))];
        if(!title||title.length>160||!body||body.length>12000||tags.length>8||tags.some(t=>t.length>40))return failure('validation','Enter a title and content, and at most eight tags of 40 characters each.');
        if(input.imageRefs!==undefined&&!await verifiedImages(input.imageRefs))return failure('validation','Choose up to four valid local images.');
        const now=Date.now();const post:DomainSnapshot['forumPosts'][number]={id:'forum:'+crypto.randomUUID(),ownerId:p.userId,authorId:p.userId,authorName:actor.name,title,body,...(input.skill==='Other'?{}:{skill:input.skill}),tags,...(input.imageRefs?.length?{imageRefs:[...input.imageRefs]}:{}),visibility:input.visibility,status:'published',createdAt:now,updatedAt:now};
        if(input.practice){
          const practice=input.practice;
          if(p.role!=='student'||input.skill==='Other'||!Array.isArray(practice.answers)||!Number.isInteger(practice.durationSeconds)||practice.durationSeconds<0||practice.durationSeconds>86400)return invalid();
          const exercise=subjectiveParts(snapshot,input.skill).find(x=>x.id===practice.partId);
          if(!exercise||practice.answers.length!==exercise.questions.length)return failure('validation','The exercise changed. Reopen it and answer every question.');
          const formatted:string[]=[]; const answers=[];
          for(const question of exercise.questions){
            const answer=practice.answers.find(a=>a?.questionId===question.id);
            if(!answer)return failure('validation','Answer every question.');
            if(input.skill==='Writing'){
              if(typeof answer.text!=='string'||!answer.text.trim()||answer.text.length>10000)return invalid();
              answers.push({questionId:question.id,prompt:question.prompt,context:question.context,imageRef:question.imageRef,text:answer.text.trim()});
              formatted.push(question.prompt+'\n'+answer.text.trim());
            }else{
              if(typeof answer.audioRef!=='string'||!Number.isInteger(answer.seconds)||answer.seconds!<1||answer.seconds!>600)return invalid();
              try{const media=await getCoverMedia(answer.audioRef);if(!media||coverMediaKind(media.mime)!=='audio'||media.bytes.size<1||media.bytes.size>3*1024*1024)return invalid();}catch{return failure('storage-unavailable','Audio could not be verified.');}
              answers.push({questionId:question.id,prompt:question.prompt,context:question.context,imageRef:question.imageRef,audioRef:answer.audioRef,seconds:answer.seconds});
              formatted.push(question.prompt+'\nAudio recording ('+answer.seconds+'s)');
            }
          }
          post.body=formatted.join('\n\n');if(post.body.length>12000)return failure('validation','Combined answer exceeds 12,000 characters.');
          const submissionId='submission:'+crypto.randomUUID();post.submissionId=submissionId;
          snapshot.submissions.push({id:submissionId,ownerId:p.userId,studentId:p.userId,skill:input.skill,title:exercise.title,status:'posted',visibility:input.visibility,relatedForumPostId:post.id,taskId:exercise.id,content:JSON.stringify({kind:'bandup-local-practice',answers,review:practiceReviewSnapshot(exercise)}),durationSeconds:practice.durationSeconds,createdAt:now,updatedAt:now});
          snapshot.practiceHistory.unshift({id:'history:'+crypto.randomUUID(),ownerId:p.userId,userId:p.userId,skill:input.skill,title:exercise.title,timestamp:now,durationSeconds:practice.durationSeconds,submissionId,exerciseId:exercise.id});
        }
        snapshot.forumPosts.push(post);return save(context.value,write,input.practice?feedView(snapshot,post,p):postView(post),true,JSON.stringify(['forum.create',title,body,input.skill,tags,input.visibility,input.imageRefs??[],...(input.practice?[input.practice]:[])]));
      },
      setVisibility: async (postId, visibility, write) => {
        if (!options.enableMutationWorkflows) return unsupported('forum.setVisibility', ['student', 'teacher', 'admin'], { collection: 'forumPosts', id: postId });
        const context = await load('forum.setVisibility', ['student']); if (!context.ok) return context;
        if (!id(postId) || !['PUBLIC', 'PRIVATE'].includes(visibility)) return invalid();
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
      reviseOwnGrade:async(gradeId,input,write)=>{
        if(!options.enableMutationWorkflows)return notSupported();const context=await load('grading.reviseOwnGrade',['teacher']);if(!context.ok)return context;
        const {snapshot,principal:p}=context.value;const validBand=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=9&&Number.isInteger(v*2);
        if(!p||!id(gradeId)||!input||!validBand(input.bandScore)||!Array.isArray(input.rubricScores)||input.rubricScores.length!==4||!input.rubricScores.every(validBand)||typeof input.feedback!=='string'||!input.feedback.trim()||input.feedback.length>6000)return invalid();
        const calculatedBand=calculateOverallBand(input.rubricScores);if(calculatedBand===null)return invalid();
        const grade=snapshot.grading.find(g=>g.id===gradeId&&g.ownerId===p.userId&&g.teacherId===p.userId);
        const submission=grade&&snapshot.submissions.find(s=>s.id===grade.submissionId&&s.status==='graded'&&s.studentId===s.ownerId&&['Writing','Speaking'].includes(s.skill));
        const candidates=submission?snapshot.forumPosts.filter(x=>(x.id===submission.relatedForumPostId||x.submissionId===submission.id)&&linkedPractice(snapshot,x)?.submission.id===submission.id&&x.status==='published'):[];const post=candidates.length===1?candidates[0]:undefined;
        if(!grade||!submission||!post||snapshot.forumPosts.filter(x=>x.submissionId===submission.id&&x.id!==post.id).length>0||snapshot.grading.filter(g=>g.submissionId===submission.id).length!==1||snapshot.users.find(u=>u.id===p.userId)?.status!=='active'||snapshot.forumReports.some(r=>r.postId===post.id&&r.status==='open'))return denied();
        // Editing the teacher's own feedback does not read or return the learner's private post.
        const now=Date.now();post.submissionId=submission.id;submission.relatedForumPostId=post.id;Object.assign(grade,{bandScore:calculatedBand,rubricScores:[...input.rubricScores],feedback:input.feedback.trim(),updatedAt:now});submission.updatedAt=now;
        for(const h of snapshot.practiceHistory)if(h.ownerId===submission.ownerId&&h.submissionId===submission.id){h.score=grade.bandScore;h.updatedAt=now;}
        snapshot.notifications.push({id:'notification:'+crypto.randomUUID(),recipientId:submission.studentId,content:'Your '+submission.skill+' practice feedback has been updated: '+submission.title,createdAt:now,updatedAt:now,readBy:[],relatedRoute:'/workspace/student/forum?post='+encodeURIComponent(post.id),relatedEntityId:post.id});
        return save(context.value,write,gradeView(grade),true,JSON.stringify(['grading.reviseOwnGrade',gradeId,input]));
      },
      gradePractice:async(postId,input,write)=>{
        if(!options.enableMutationWorkflows)return notSupported();const context=await load('grading.gradePractice',['teacher']);if(!context.ok)return context;
        const {snapshot,principal:p}=context.value;
        const validBand=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=9&&Number.isInteger(v*2);
        if(!p||!id(postId)||!input||!validBand(input.bandScore)||!Array.isArray(input.rubricScores)||input.rubricScores.length!==4||!input.rubricScores.every(validBand)||typeof input.feedback!=='string'||!input.feedback.trim()||input.feedback.length>6000)return invalid();
        const calculatedBand=calculateOverallBand(input.rubricScores);if(calculatedBand===null)return invalid();
        const post=snapshot.forumPosts.find(x=>x.id===postId);
        if(input.editExisting===true){
          const linked=post&&canAssessForumPost(snapshot,post,p)&&linkedPractice(snapshot,post);
          const grade=linked&&snapshot.grading.find(g=>g.submissionId===linked.submission.id&&g.teacherId===p.userId&&g.ownerId===p.userId);
          if(!post||!linked||!grade||linked.submission.status!=='graded'||snapshot.users.find(u=>u.id===p.userId)?.status!=='active'||snapshot.forumReports.some(r=>r.postId===post.id&&r.status==='open'))return denied();
          const now=Date.now();post.submissionId=linked.submission.id;linked.submission.relatedForumPostId=post.id;Object.assign(grade,{bandScore:calculatedBand,rubricScores:[...input.rubricScores],feedback:input.feedback.trim(),updatedAt:now});linked.submission.updatedAt=now;
          for(const h of snapshot.practiceHistory)if(h.ownerId===linked.submission.ownerId&&h.submissionId===linked.submission.id){h.score=grade.bandScore;h.updatedAt=now;}
          snapshot.notifications.push({id:'notification:'+crypto.randomUUID(),recipientId:linked.submission.studentId,content:'Your '+linked.submission.skill+' practice feedback has been updated: '+linked.submission.title,createdAt:now,updatedAt:now,readBy:[],relatedRoute:'/workspace/student/forum?post='+encodeURIComponent(postId),relatedEntityId:postId});
          return save(context.value,write,gradeView(grade),true,JSON.stringify(['grading.gradePractice',postId,input]));
        }
        if(!post||!reviewable(snapshot,post,p))return failure('conflict','This submission is not available for grading. Refresh the queue.');
        const now=Date.now(),linked=linkedPractice(snapshot,post);
        let candidate=linked?.submission;
        if(!candidate){
          const skill=post.skill??input.assessmentSkill;
          if(!canGradeStandalonePost(snapshot,post)||(skill!=='Writing'&&skill!=='Speaking'))return failure('validation','Choose Writing or Speaking for this assessment.');
          candidate={id:'forum-grade:'+crypto.randomUUID(),ownerId:post.authorId,studentId:post.authorId,skill,title:post.title,visibility:'PUBLIC',status:'posted',relatedForumPostId:post.id,createdAt:post.createdAt??now,updatedAt:now};
          snapshot.submissions.push(candidate);
        }
        const submission=candidate;
        // Repair a single verified missing link; never match by title or duplicate content.
        submission.relatedForumPostId=post.id;post.submissionId=submission.id;
        const grade={id:'grade:'+crypto.randomUUID(),ownerId:p.userId,teacherId:p.userId,submissionId:submission.id,bandScore:calculatedBand,rubricScores:[...input.rubricScores],feedback:input.feedback.trim(),createdAt:now,updatedAt:now};
        snapshot.grading.push(grade);submission.status='graded';submission.updatedAt=now;
        for(const h of snapshot.practiceHistory)if(h.ownerId===submission.ownerId&&h.submissionId===submission.id){h.score=grade.bandScore;h.updatedAt=now;}
        snapshot.notifications.push({id:'notification:'+crypto.randomUUID(),recipientId:submission.studentId,content:'Your '+submission.skill+' practice has been graded: '+submission.title,createdAt:now,updatedAt:now,readBy:[],relatedRoute:'/workspace/student/forum?post='+encodeURIComponent(postId),relatedEntityId:postId});
        return save(context.value,write,gradeView(grade),true,JSON.stringify(['grading.gradePractice',postId,input]));
      },
      mine: () => read('grading.mine', ['teacher'], ({ snapshot, principal: p }) => ok(snapshot.grading.filter(g=>g.ownerId===p?.userId).map(g=>{
       const s=snapshot.submissions.find(x=>x.id===g.submissionId);
       const candidates=s?snapshot.forumPosts.filter(x=>(x.id===s.relatedForumPostId||x.submissionId===s.id)&&linkedPractice(snapshot,x)?.submission.id===s.id&&x.status==='published'):[];
       const linked=candidates.length===1?candidates[0]:undefined;
       const post=linked&&canReadForumPost('teacher',p?.userId??null,linked)?linked:undefined;
       const ownFeedbackEditable=!!(s&&linked&&s.status==='graded'&&s.studentId===s.ownerId&&['Writing','Speaking'].includes(s.skill)&&g.teacherId===p?.userId&&snapshot.users.find(u=>u.id===p?.userId)?.status==='active'&&snapshot.grading.filter(x=>x.submissionId===s.id).length===1&&!snapshot.forumPosts.some(x=>x.submissionId===s.id&&x.id!==linked.id)&&!snapshot.forumReports.some(r=>r.postId===linked.id&&r.status==='open'));
       return {...gradeView(g),...(s?{submissionTitle:s.title,submissionSkill:s.skill}:{}),...(post?{submissionPostId:post.id,gradeEditable:feedView(snapshot,post,p).gradeEditable===true}:{}),ownFeedbackEditable};
      }))),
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
      managed:async()=>options.enableMutationWorkflows?read('applications.managed',['admin'],({snapshot})=>ok(snapshot.applications.map(applicationView))):notSupported(),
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
        if(reason.trim().length>4000)return invalid();
        if(decision==='rejected'){
          const notificationId='application-rejected:'+application.id;
          if(snapshot.notifications.some(n=>n.id===notificationId))return failure('invalid-state','The application notification needs review.');
          application.status='rejected';application.decisionReason=reason.trim();application.decidedBy=p!.userId;application.decidedAt=Date.now();
          // Owner-approved local policy: the applicant remains pending, not activated.
          snapshot.notifications.push({id:notificationId,recipientId:account.id,content:'Your Teacher / Volunteer application was not approved. Check your application status for the reason.',createdAt:application.decidedAt,readBy:[],relatedEntityId:application.id});
          return save(context.value,write,applicationView(application),true,JSON.stringify(['application',applicationId,decision,reason.trim()]));
        }
        const notificationId = `application-approved:${application.id}`;
        if (snapshot.notifications.some((n) => n.id === notificationId)) return failure('invalid-state', 'The application notification needs review.');
        application.status = 'approved'; application.decisionReason = reason.trim(); application.decidedBy = p!.userId; application.decidedAt = Date.now();
        account.status = 'active';
        snapshot.notifications.push({ id: notificationId, recipientId: account.id, content: 'Your Teacher / Volunteer application has been approved. Email delivery is unavailable.',
          createdAt: application.decidedAt, readBy: [], relatedEntityId: application.id });
        return save(context.value, write, applicationView(application), true, JSON.stringify(['application', applicationId, decision, reason.trim()]));
      },
    },
    subscribe: (listener) => options.storage.subscribe(() => { try { listener(); } catch { /* Subscribers do not change persistence results. */ } }),
  };
}
