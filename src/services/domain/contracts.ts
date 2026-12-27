import type {SubjectiveSkill,SubjectivePart,PracticeSubmission,PracticeAnswer,PracticeReview} from './subjectivePractice';
import type {LearningTargets} from './learningTargets';
import type { AppRole, Skill } from '../../types/common';
import type { User, UserProfile } from '../../types/user';
import type { TeacherProfessionalProfile } from './teacherProfessionalProfile';
import type { LearningHistory, LearningNote, StudyTask } from '../../types/learning';
import type { ExamAnswer, ExamResult, ExamSession } from '../../types/exam';
import type { Submission, SubmissionVisibility } from '../../types/submission';
import type { ForumPost, PostModerationAction } from '../../types/forum';
import type { GradingRecord } from '../../types/grading';
import type { AppNotification } from '../../types/notification';
import type { VolunteerApplication } from '../../types/application';
import type { QuestionBankSet } from '../../types/question-bank';
import type { AuthorTest } from './questionAuthoring';
import type { MockTestDraft } from './mockTestDraft';
import type { PracticeSection, PracticeQuestion, QuestionGroup } from '../../types/practice';
import type { DomainSnapshot } from './schema';

export type DomainErrorCode = 'unauthenticated' | 'forbidden' | 'not-found' | 'validation' |
  'invalid-state' | 'conflict' | 'storage-unavailable' | 'corrupt-data' | 'unsupported-schema' |
  'invalid-json' | 'invalid-snapshot' | 'storage-read-failed' | 'storage-write-failed' |
  'serialization-failed' | 'migration-pending' | 'recovery-required' |
  'unsupported' | 'not-ready' | 'network-failed' | 'request-cancelled' | 'request-timeout' | 'invalid-response' | 'http-failed' | 'server-error' | 'committed-obsolete';
export interface BackendError {
  code: string;
  message: string;
  details: { path: string; message: string; code?: string }[];
}
export interface DomainError {
  code: DomainErrorCode;
  message: string;
  retryable: boolean;
  status?: number;
  backend?: BackendError;
}
export type Result<T> = { ok: true; value: T } | { ok: false; error: DomainError };
export const failure = (code: DomainErrorCode, message: string, retryable = false): Result<never> =>
  ({ ok: false, error: { code, message, retryable } });

export interface OwnedRecord { id: string; ownerId: string }
export type OwnedNote = Omit<LearningNote, 'id'> & OwnedRecord;
export type OwnedStudyTask = Omit<StudyTask, 'id'> & OwnedRecord;
export type OwnedHistory = LearningHistory & OwnedRecord & {submissionPostId?:string};
type NonEmptySkillScores = { [K in Skill]: Record<K, number> & Partial<Record<Exclude<Skill, K>, number>> }[Skill];
// The legacy UI session type permits an empty result. The staged completed
// contract requires actual result data; it does not invent a scoring formula.
export type FinalizedExamResult = ExamResult & ({ score: number } | { band: number } | { correct: number } |
  { incorrect: number } | { unanswered: number } | { skillScores: NonEmptySkillScores });
export type OwnedAttempt = Omit<ExamSession, 'status' | 'stage' | 'result'> & OwnedRecord & (
  { status: 'completed'; stage: 'Completed'; result: FinalizedExamResult } |
  { status: Exclude<ExamSession['status'], 'completed'>; stage: ExamSession['stage']; result?: ExamResult }
);
export type OwnedSubmission = Submission & OwnedRecord;
export type OwnedForumPost = ForumPost & OwnedRecord & {viewerLiked?:boolean;graded?:boolean;forumAssessment?:boolean;assessmentSkill?:Skill;practiceAnswers?:PracticeAnswer[];practiceReview?:PracticeReview;reviewable?:boolean;gradeEditable?:boolean;practiceGrade?:{bandScore:number;feedback:string;rubricScores?:number[];teacherName:string;verified?:boolean;editedAt?:number};practiceOwner?:{editableAnswers?:PracticeAnswer[];visibility:SubmissionVisibility;canDelete?:boolean}; authorAvatarUrl?:string; apiSectionId?:string; apiEditedAt?:string|null; apiGrade?:OwnedGrade; apiBand?:number; apiDuration?:number; apiPriority?:number; apiWaitingHours?:number; apiWordCount?:number; apiPermissions?:{canEdit:boolean;canDelete:boolean;canChangeVisibility:boolean;canComment:boolean;canVote:boolean} };
export type OwnedGrade = GradingRecord & OwnedRecord & {submissionPostId?:string;submissionTitle?:string;gradeEditable?:boolean;ownFeedbackEditable?:boolean;submissionSkill?:string};
export type OwnedApplication = VolunteerApplication & OwnedRecord;
export type AccountView = Omit<User, 'profile'> & { profile?: Pick<UserProfile, 'shortName' | 'label' | 'joinedAt' | 'avatarDataUrl'>; professionalProfile?: TeacherProfessionalProfile };
// Admin profile fields are deliberately separate from login identity and evidence.
export interface ManagedProfileInput { name:string; shortName:string; phone:string; bio:string }
export type ManagedAccountDetail = AccountView & { editable:ManagedProfileInput; qualification?:{ielts?:string;certificate?:string;applicationId?:string;applicationStatus?:VolunteerApplication['status'];description?:string;submittedAt?:number;decisionReason?:string}; learningTargets?:LearningTargets; activity:{attempts:number;submissions:number;grades:number;posts:number} };
// Display metadata only: never include question prompts or answer keys.
export interface ReadingFilterMetadata { questionTypes?: string[]; passages?: string[] }
export interface ReadingCatalogItem extends ReadingFilterMetadata { id: string; title: string; coverRef?:string; timeLimitLabel?:string; skill?:import('../../types/common').Skill|'Mock Test'; source?: string; questionCount?: number }
import type { LifecycleRequest, LifecycleOutcome } from '../repositories/testLifecycle';
export type ContentSummary = Omit<QuestionBankSet, 'sections' | 'authoring' | 'mockDefinition'> & ReadingFilterMetadata & { sectionNumbers?:number[]; coverRef?:string; readingReady?: boolean; authoringAvailable?: boolean; mockDraft?: MockTestDraft; attemptCount?:number; mockReferences?:number; apiBankKind?:'test'|'section'|'forum'; apiBankEditMode?:string };

// An adapter resolves/revalidates the session itself on EVERY call. Caller-supplied
// ownerId/role is never authorization. Client mocks are not a security boundary.
export interface Principal { userId: string; role: AppRole }
export interface WriteOptions { expectedRevision: number; operationId: string; timeLimitMinutes?:number }
export interface Commit<T> { value: T; revision: number }
export type WriteResult<T> = Promise<Result<Commit<T>>>;
export interface UserRepository {
  me(): Promise<Result<AccountView>>;
  managedDetail?(userId:string):Promise<Result<ManagedAccountDetail>>;
  updateManagedProfile?(userId:string,input:ManagedProfileInput,options:WriteOptions):WriteResult<ManagedAccountDetail>;
  managed(): Promise<Result<AccountView[]>>;
  updateProfile(input: Pick<User, 'name'> & { avatarDataUrl?: string | null; professionalProfile?: TeacherProfessionalProfile }, options: WriteOptions): WriteResult<AccountView>;
  setStatus(userId: string, status: 'active' | 'blocked', options: WriteOptions): WriteResult<AccountView>;
}
export type NoteInput=Pick<LearningNote,'type'|'heading'|'meaning'|'example'|'source'|'reference'>;
export type NoteMutation={kind:'create';note:NoteInput}|{kind:'edit';id:string;note:NoteInput}|{kind:'delete';id:string};
export interface LearningRepository {
  manageNote?(input:NoteMutation,options:WriteOptions):WriteResult<OwnedNote>;
  targets?():Promise<Result<LearningTargets>>;
  saveTargets?(input:LearningTargets,options:WriteOptions):WriteResult<LearningTargets>;
  notes(): Promise<Result<OwnedNote[]>>;
  plan(): Promise<Result<Record<string, OwnedStudyTask[]>>>;
  history(): Promise<Result<OwnedHistory[]>>;
  setTaskDone(taskId: string, done: boolean, options: WriteOptions): WriteResult<OwnedStudyTask>;
}
// Frontend-only view contracts; not approved Express wire DTOs.
export type PracticeQuestionView = Pick<PracticeQuestion, 'id' | 'number' | 'prompt' | 'options'> & { units?: number; control?: import('./practiceAttempt').PracticeControl };
export type PracticeSectionView = Omit<PracticeSection, 'groups'> & {
  partNumber?: number;
  remoteAudioUrl?: string;
  groups: (Omit<QuestionGroup, 'questions'> & { questions: PracticeQuestionView[]; remoteImageUrl?: string })[];
};
export interface PracticeCatalogView {
  sets: (ReadingCatalogItem & { questionCount: number })[];
  attempts: { id: string; questionSetId: string; title: string; skill?:'Reading'|'Listening'; status: 'in_progress' | 'completed'; score?: number; total?:number; durationSeconds?:number; startedAt?:number; partLabel?:string; counts?:import('./historyAnalytics').AnalyticsCount }[];
}
export interface ReadingReviewMark { id:string; number:number; prompt:string; options:string[]; answer:string; accepted:string[]; explanation:string; status:'correct'|'incorrect'|'unanswered'; points?:{score:number;units:number}; control?:import('./practiceAttempt').PracticeControl }
export interface ReadingReview { title:string; origin:'captured'|'legacy-verified'|'backend-current'; sections:{id:string;title:string;content:string;contentHtml?:string;audioRef?:string;audioStart?:number;audioEnd?:number;transcript?:string;instructions:string;groups:{id:string;type:string;instruction:string;instructionHtml:string;content:string;imageRef?:string;layout?:import('../../types/practice').QuestionLayout;choiceBank:string[];questions:ReadingReviewMark[]}[]}[] }
export interface PracticeSessionView { title: string; attempt: OwnedAttempt; sections: PracticeSectionView[]; review?: ReadingReview; deadlineAt?:number; maxScore?:number; gradeHistory?:{at:number;reason:string;score?:number}[] }
export interface AttemptRepository {
  analysis?(skill:'Reading'|'Listening'):Promise<Result<import('./historyAnalytics').HistoryAnalysis>>;
  catalog(): Promise<Result<PracticeCatalogView>>;
  session(attemptId: string): Promise<Result<PracticeSessionView>>;
  start(setId: string, options: WriteOptions): WriteResult<OwnedAttempt>;
  get(attemptId: string): Promise<Result<OwnedAttempt>>;
  saveAnswers(attemptId: string, answers: ExamAnswer[], options: WriteOptions): WriteResult<OwnedAttempt>;
  // Coupled attempt/result/history commit; repeated operationId returns the same
  // finalized result. The adapter, not the caller, calculates authoritative scores.
  submit(attemptId: string, options: WriteOptions, answers?:ExamAnswer[]): WriteResult<OwnedAttempt>;
}
export interface ContentRepository { subjectiveParts?(skill:SubjectiveSkill):Promise<Result<SubjectivePart[]>>; lifecycle?(request:LifecycleRequest,options:WriteOptions):WriteResult<LifecycleOutcome>; published(): Promise<Result<ContentSummary[]>>; managed?(): Promise<Result<ContentSummary[]>>; getAuthoring?(id: string): Promise<Result<AuthorTest>>; saveAuthoring?(test: AuthorTest, publish: boolean, options: WriteOptions): WriteResult<AuthorTest>; saveMockDraft?(draft: MockTestDraft, options: WriteOptions): WriteResult<MockTestDraft> }
export type PracticeManagementInput={kind:'edit';answers:{questionId:string;text:string}[];visibility?:SubmissionVisibility;title?:string;tags?:string[]}|{kind:'metadata';title:string;tags:string[]}|{kind:'visibility';visibility:SubmissionVisibility}|{kind:'delete'};
export interface ForumCreateInput {imageRefs?:string[];practice?:PracticeSubmission;title:string;body:string;skill:'Writing'|'Speaking'|'Other';tags:string[];visibility:SubmissionVisibility}
export interface ForumCommentView {id:string;authorName:string;authorAvatarUrl?:string;body:string;parentId?:string|null;createdAt?:number;reactionCount?:number;viewerLiked?:boolean; authorId?:string; deleted?:boolean }
export interface ModerationItem {id:string; postId?:string; title?:string; body?:string; imageRefs?:string[]; reason:string; detail?:string; status:'open'|'resolved'|'dismissed'; createdAt?:number; canHide:boolean}
export interface ModerationArchiveItem {postId:string;title:string;body:string;imageRefs?:string[];authorName?:string;visibility:'PUBLIC'|'PRIVATE';status:'hidden'|'deleted';removedAt:number;expiresAt:number;reason?:string}
export interface PostModerationResult {postId:string;status:'published'|'hidden'|'deleted'}
export interface ForumRepository {
  moderatePost?(postId:string,input:{action:PostModerationAction;reason:string},options:WriteOptions):WriteResult<PostModerationResult>;
  moderationArchive?():Promise<Result<ModerationArchiveItem[]>>;
  likeComment?(postId:string,commentId:string,liked:boolean,options:WriteOptions):WriteResult<ForumCommentView>;
  editComment?(postId:string,commentId:string,body:string,options:WriteOptions):WriteResult<ForumCommentView>;
  deleteComment?(postId:string,commentId:string,options:WriteOptions):WriteResult<void>;
  managePractice?(postId:string,input:PracticeManagementInput,options:WriteOptions):WriteResult<OwnedForumPost>;
  manageOwn?(postId:string,input:{kind:'edit';title:string;body:string;tags:string[];imageRefs?:string[]}|{kind:'visibility';visibility:SubmissionVisibility}|{kind:'delete'},options:WriteOptions):WriteResult<OwnedForumPost>;
  reports?():Promise<Result<ModerationItem[]>>;
  reviewReport?(id:string,decision:'dismiss'|'hide',options:WriteOptions):WriteResult<ModerationItem[]>;
  interact?(postId:string,input:{kind:'like'|'share'|'report';liked?:boolean;reason?:string;detail?:string},options:WriteOptions):WriteResult<OwnedForumPost>;
  comments?(postId:string):Promise<Result<ForumCommentView[]>>;
  addComment?(postId:string,input:{body:string;parentId?:string|null},options:WriteOptions):WriteResult<ForumCommentView>;
  create?(input:ForumCreateInput, options:WriteOptions):WriteResult<OwnedForumPost>;
  list(): Promise<Result<OwnedForumPost[]>>;
  get(postId: string): Promise<Result<OwnedForumPost>>;
  // Post and linked submission visibility must change in one commit.
  setVisibility(postId: string, visibility: SubmissionVisibility, options: WriteOptions): WriteResult<OwnedForumPost>;
}
export interface GradePracticeInput {apiEditedAt?:string|null;editExisting?:boolean;assessmentSkill?:'Writing'|'Speaking';bandScore:number;rubricScores:number[];feedback:string}
export interface GradingRepository {
  reviseOwnGrade?(gradeId:string,input:GradePracticeInput,options:WriteOptions):WriteResult<OwnedGrade>;
  gradePractice?(postId:string,input:GradePracticeInput,options:WriteOptions):WriteResult<OwnedGrade>;
  mine(): Promise<Result<OwnedGrade[]>>;
  forSubmission(submissionId: string): Promise<Result<OwnedGrade[]>>;
}
export interface NotificationRepository {
  mine(): Promise<Result<AppNotification[]>>;
  markRead(notificationId: string, options: WriteOptions): WriteResult<AppNotification>;
  markAllRead(options: WriteOptions): WriteResult<number>;
}
export interface ApplicationRepository {
  managed?():Promise<Result<OwnedApplication[]>>;
  // Applicant identity/proof contract is pending; email and application ID alone
  // must not authorize a read. No invented applicant authentication flow here.
  pendingReview(): Promise<Result<VolunteerApplication[]>>;
  decide(applicationId: string, decision: 'approved' | 'rejected', reason: string,
    options: WriteOptions): WriteResult<OwnedApplication>;
}
export interface DomainRepositories {
  users: UserRepository; learning: LearningRepository; attempts: AttemptRepository;
  content: ContentRepository; forum: ForumRepository; grading: GradingRepository;
  notifications: NotificationRepository; applications: ApplicationRepository;
  // Invalidation fires only after a verified commit; refresh also on account
  // switches and external storage events. Unsubscribe prevents stale consumers.
  subscribe(onInvalidated: () => void): () => void;
}
export interface SnapshotStorage {
  read(): Promise<Result<unknown | null>>;
  // One atomic envelope write, checked against the previous revision. A local
  // adapter must report unsupported cross-tab CAS, never promise server locking.
  compareAndSwap(expectedRevision: number | null, snapshot: DomainSnapshot): Promise<Result<void>>;
}
