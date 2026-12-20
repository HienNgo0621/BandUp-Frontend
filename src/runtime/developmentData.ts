import type { AppDataSnapshot } from '../services/storage/legacyMigration';
import type { DomainSnapshot } from '../services/domain/schema';
import type { User } from '../types/user';
import type { AuthSession } from '../types/auth';
import { createRepositoryFixture } from '../services/repositories/mockFixtures';
import { accountView, ownAccountView, contentSummary, notificationView, postView } from '../services/repositories/projections';
import { canReadForumPost } from '../services/domain/forumPolicy';
import { isRegisteredStudent, linkedRegistration, isRegisteredTeacher, linkedTeacherApplication } from './developmentAccounts';

// These are deliberately public, synthetic development accounts, not real credentials.
export const DEV_PASSWORD = 'BandUpDev2026!';
export const DEV_IDS = ['fixture:student:a', 'fixture:student:b', 'fixture:teacher:a', 'fixture:teacher:b', 'fixture:admin', 'fixture:teacher:applicant'] as const;
export function createDevelopmentFixture(): DomainSnapshot {
  const s = createRepositoryFixture();
  s.attempts = [];
  s.questionBank = [{ id: 'runtime:reading:garden', title: 'A community garden', skill: 'Reading', status: 'Published',
    source: 'BandUp practice material', questionCount: 3, sections: [{ id: 'garden:part1', title: 'A community garden',
      instructions: 'Read the passage and answer the questions.', content: 'In 2024, residents of Green Lane transformed an unused plot into a community garden. Volunteers meet every Saturday to grow vegetables and herbs. The garden collects rainwater to reduce the use of tap water. Produce is shared among local families, and any surplus is donated to a nearby food bank. The garden is open to visitors free of charge.',
      groups: [{ id: 'garden:short', type: 'Short Answer', startQuestionNumber: 1, questions: [
        { id: 'garden:q1', number: 1, prompt: 'In what year was the garden created?', answerKey: '2024' },
        { id: 'garden:q2', number: 2, prompt: 'On which day do the volunteers meet?', answerKey: 'Saturday' },
      ] }, { id: 'garden:tf', type: 'True / False / Not Given', startQuestionNumber: 3, questions: [
        { id: 'garden:q3', number: 3, prompt: 'Visitors have to pay to enter the garden.', answerKey: 'False' },
      ] }] }] }];
  s.users.push({ id: 'fixture:teacher:applicant', name: 'Synthetic applicant', role: 'teacher', status: 'pending', label: 'Teacher / Volunteer' });
  s.applications = [{ id: 'fixture:application:one', ownerId: 'fixture:teacher:applicant', first: 'Synthetic', last: 'Applicant', email: 'applicant@example.test', qualification: 'Synthetic teaching qualification', status: 'pending', submittedAt: 1 }];
  return s;
}
export function findDevUser(snapshot: DomainSnapshot, identifier: string): User | null {
  const key = identifier.trim().toLowerCase();
  const matches = snapshot.users.filter(u => (DEV_IDS.some(id => id === u.id) && u.id === key) ||
    ((isRegisteredStudent(u.id) && linkedRegistration(snapshot, u) || isRegisteredTeacher(u.id) && linkedTeacherApplication(snapshot, u)) && (u.id === key || u.email === key)));
  return matches.length === 1 ? matches[0] : null;
}
export function sessionUser(snapshot: DomainSnapshot, session: AuthSession | null): User | null {
  if (!session) return null;
  const user = findDevUser(snapshot, session.userId);
  return user && user.id === session.userId && user.role === session.role && ['active', 'muted'].includes(user.status) &&
    (!isRegisteredStudent(user.id) || linkedRegistration(snapshot, user)?.status === 'verified') &&
    (!isRegisteredTeacher(user.id) || linkedTeacherApplication(snapshot, user)?.status === 'approved') ? ownAccountView(user) : null;
}
// Narrow compatibility projection for existing header and public Forum. All writes
// go through the v2 repository; this object is never used as a persistence snapshot.
export function developmentShellData(snapshot: DomainSnapshot, user: User | null): AppDataSnapshot {
  const posts = snapshot.forumPosts.filter(p => canReadForumPost(user?.role ?? 'guest', user?.id ?? null, p)).map(postView);
  const postIds = new Set(posts.map(p => p.id));
  return { schemaVersion: 2, users: user ? [accountView(user)] : [],
    questionBank: snapshot.questionBank.filter(q => q.status === 'Published').map(contentSummary),
    notifications: user ? snapshot.notifications.filter(n => n.recipientId === user.id || n.recipientId === `all:${user.role}`).map(n => notificationView(n, user.id)) : [],
    forumPosts: posts, forumComments: snapshot.forumComments.filter(c => postIds.has(c.postId) && !c.hidden).map(c => ({ id: c.id, postId: c.postId, authorId: c.authorId, body: c.body, parentId: c.parentId, hidden: c.hidden, createdAt: c.createdAt, updatedAt: c.updatedAt })),
    forumTopics: [], legacy: {}, migratedAt: null, registrations: [], applications: [], submissions: [], grading: [], forumReports: [], practiceHistory: [], notes: [], studyPlan: {}, preferences: {}, supportMessages: [] };
}
