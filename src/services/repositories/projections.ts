import type {ManagedAccountDetail} from '../domain/contracts';
import {parseTeacherProfessionalProfile,teacherProfessionalProfile} from '../domain/teacherProfessionalProfile';
import type {DomainSnapshot} from '../domain/schema';
import {parseTargets} from '../domain/learningTargets';
import type { AccountView, ContentSummary, OwnedApplication, OwnedAttempt, OwnedForumPost, OwnedGrade, OwnedHistory, OwnedNote, OwnedStudyTask } from '../domain/contracts';
import type { User } from '../../types/user';
import { isAvatarDataUrl } from '../domain/avatar';
import type { QuestionBankSet } from '../../types/question-bank';
import type { AppNotification } from '../../types/notification';
import { finalizedResult } from '../domain/snapshotValidation';

// Explicit fields are intentional. Validators accept legacy extensions; ordinary
// reads must not expose them, credentials, recovery context or future answer keys.
export const accountView = (u: User): AccountView => ({
  id: u.id, name: u.name, email: u.email, role: u.role, status: u.status, label: u.label,
  createdAt: u.createdAt, updatedAt: u.updatedAt,
  profile: u.profile === undefined ? undefined : {
    shortName: u.profile.shortName, label: u.profile.label, joinedAt: u.profile.joinedAt,
  },
});
// Avatar belongs to the authenticated own-account projection, not managed account lists.
export const ownAccountView = (u: User,snapshot?:DomainSnapshot): AccountView => {
  const view = accountView(u);
  const avatar = u.profile?.avatarDataUrl;
  if (isAvatarDataUrl(avatar)) view.profile = { ...view.profile, avatarDataUrl: avatar };
  if(snapshot&&u.role==='teacher')view.professionalProfile=teacherProfessionalProfile(snapshot,u);
  return view;
};
// Evidence is an unresolved file/proof contract. Never forward arbitrary payloads.
export const applicationView = (a: OwnedApplication): OwnedApplication => ({
  id: a.id, ownerId: a.ownerId, first: a.first, last: a.last, email: a.email,
  qualification: a.qualification, status: a.status, submittedAt: a.submittedAt,
  decisionReason: a.decisionReason, decidedBy: a.decidedBy, decidedAt: a.decidedAt,
  createdAt: a.createdAt, updatedAt: a.updatedAt,
});
export const contentSummary = (q: QuestionBankSet): ContentSummary => ({
  id: q.id, title: q.title, skill: q.skill, status: q.status, source: q.source,...(q.authoring?.test.coverRef?{coverRef:q.authoring.test.coverRef}:{}),
  questionCount: q.questionCount, durationMinutes: q.durationMinutes, createdAt: q.createdAt, updatedAt: q.updatedAt,
});
export const noteView = (n: OwnedNote): OwnedNote => ({
  id: n.id, ownerId: n.ownerId, type: n.type, heading: n.heading, meaning: n.meaning,
  example: n.example, source: n.source, dateLabel: n.dateLabel,
  reference: n.reference === undefined ? undefined : {
    kind: n.reference.kind, title: n.reference.title, token: n.reference.token, question: n.reference.question, quote:n.reference.quote,
  },
});
export const taskView = (t: OwnedStudyTask): OwnedStudyTask => ({
  id: t.id, ownerId: t.ownerId, title: t.title, skill: t.skill, minutes: t.minutes, done: t.done,
});
export const historyView = (h: OwnedHistory): OwnedHistory => ({
  id: h.id, ownerId: h.ownerId, userId: h.userId, title: h.title, skill: h.skill, timestamp: h.timestamp,
  durationSeconds: h.durationSeconds, score: h.score, submissionId:h.submissionId, exerciseId:h.exerciseId, createdAt: h.createdAt, updatedAt: h.updatedAt,
});
export const postView = (p: OwnedForumPost): OwnedForumPost => ({
  id: p.id, ownerId: p.ownerId, authorId: p.authorId, authorName: p.authorName, title: p.title, body: p.body,
  skill: p.skill, topicId: p.topicId, topicKey: p.topicKey, tags: [...p.tags], ...(p.imageRefs?{imageRefs:[...p.imageRefs]}:{}), visibility: p.visibility, status: p.status,
  submissionId: p.submissionId, reactionCount: p.reactionCount, commentCount: p.commentCount, shareCount: p.shareCount,
  createdAt: p.createdAt, updatedAt: p.updatedAt,
});
export const gradeView = (g: OwnedGrade): OwnedGrade => ({
  id: g.id, ownerId: g.ownerId, submissionId: g.submissionId, teacherId: g.teacherId, bandScore: g.bandScore,
  feedback: g.feedback, rubricScores: g.rubricScores === undefined ? undefined : [...g.rubricScores],
  createdAt: g.createdAt, updatedAt: g.updatedAt,
});
export const notificationView = (n: AppNotification, viewerId: string): AppNotification => ({
  id: n.id, recipientId: n.recipientId, content: n.content.replace('Email delivery is unavailable in this mock.','Email delivery is unavailable.'), createdAt: n.createdAt, updatedAt: n.updatedAt,
  readBy: n.readBy.includes(viewerId) ? [viewerId] : [], relatedRoute: n.relatedRoute, relatedEntityId: n.relatedEntityId,
});
export function attemptView(a: OwnedAttempt): OwnedAttempt {
  // Detached known fields only; extensions cannot escape through nested arrays.
  const result = a.result === undefined ? undefined : {
    score: a.result.score, band: a.result.band, correct: a.result.correct,
    incorrect: a.result.incorrect, unanswered: a.result.unanswered,
    skillScores: a.result.skillScores === undefined ? undefined : Object.fromEntries(
      (['Reading', 'Listening', 'Writing', 'Speaking'] as const).flatMap((skill) => {
        const score = a.result?.skillScores?.[skill]; return score === undefined ? [] : [[skill, score]];
      })),
  };
  const common = {
    id: a.id, ownerId: a.ownerId, userId: a.userId, questionSetId: a.questionSetId, ...(a.partId?{partId:a.partId}:{}), skill: a.skill,
    startedAt: a.startedAt, submittedAt: a.submittedAt, remainingSeconds: a.remainingSeconds,
    flaggedQuestionIds: [...a.flaggedQuestionIds],
    answers: a.answers.map((answer) => ({ questionId: answer.questionId,
      value: Array.isArray(answer.value) ? [...answer.value] : answer.value, updatedAt: answer.updatedAt })),
    createdAt: a.createdAt, updatedAt: a.updatedAt,
  };
  // Preserve the completed union through its accepted runtime guard.
  if (a.status === 'completed') {
    if (finalizedResult(result)) return { ...common, status: a.status, stage: a.stage, result };
    throw new Error('Invalid finalized projection');
  }
  return { ...common, status: a.status, stage: a.stage, result };
}

// Explicit admin-only detail. Neither arbitrary profile extensions nor certificate bytes/credential material leave this projection.
export function managedAccountDetail(snapshot:DomainSnapshot,u:User):ManagedAccountDetail {
 const details=u.profile?.details;
 const field=(key:string)=>typeof details?.[key]==='string'?String(details[key]).slice(0,1000):undefined;
 const linked=snapshot.applications.filter(a=>a.ownerId===u.id);
 const app=linked.length===1?linked[0]:undefined;
 const qualification=u.role==='teacher'?{ielts:field('IELTS'),certificate:field('Certificate'),...(app?{applicationId:app.id,applicationStatus:app.status,description:app.qualification,submittedAt:app.submittedAt,decisionReason:app.decisionReason}:{})}:undefined;
 const current=ownAccountView(u,snapshot);if(!parseTeacherProfessionalProfile(details?.bandupProfessionalProfile))delete current.professionalProfile;
 return {...current,editable:{name:u.name,shortName:u.profile?.shortName??'',phone:field('bandupContactPhone')??'',bio:field('bandupProfileBio')??''},qualification,learningTargets:u.role==='student'?parseTargets(details?.bandupLearningTargets):undefined,activity:{attempts:snapshot.attempts.filter(a=>a.ownerId===u.id).length,submissions:snapshot.submissions.filter(a=>a.ownerId===u.id).length,grades:snapshot.grading.filter(g=>g.ownerId===u.id).length,posts:snapshot.forumPosts.filter(p=>p.authorId===u.id&&p.status==='published').length}};
}
