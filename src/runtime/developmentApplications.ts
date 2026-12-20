import type { DomainSnapshot } from '../services/domain/schema';
import {createTeacherEvidenceService,type TeacherEvidenceService,type TeacherEvidenceTicket} from './teacherEvidence';
import type { SnapshotPersistence } from '../services/storage/snapshotPersistence';
import type { StorageAdapter } from '../services/storage/localStorageService';
import { hashPassword } from '../services/auth/passwordService';
import { EVIDENCE_POLICY, validateEvidence, type ApplicationDraft } from '../services/auth/applicationDraft';
import { credentialKey, isRegisteredTeacher, linkedTeacherApplication, matchesRegisteredPassword } from './developmentAccounts';

export const isDevelopmentApplication = (id: string) => /^development:application:[a-f0-9-]{36}$/.test(id);
export type ApplicationReceipt = { status: 'pending' | 'approved' | 'rejected'; submittedAt: number; decidedAt?: number | null; decisionReason?: string };
export interface SubmittedEvidenceStore { save(id: string, files: File[]): Promise<void>; read(id: string): Promise<File[]> }
export interface DevelopmentApplications extends Partial<TeacherEvidenceService> {
  submit(draft: ApplicationDraft, password: string): Promise<void>;
  status(email: string, password: string): Promise<ApplicationReceipt>;
  evidence(id: string): Promise<File[]>;
}
const emailKey = (s: string) => s.trim().toLowerCase();
const validFiles = (files: File[]) => Array.isArray(files) && files.length > 0 && files.length <= EVIDENCE_POLICY.maxFiles && files.every(f => f instanceof File && !validateEvidence(f));
const unavailable = () => new Error('Application data could not be verified. Check your status before retrying.');
// Local-only orchestration. File bytes and hashes never enter the domain snapshot.
// An ambiguous commit can leave inaccessible orphan files/hashes. Never delete
// them automatically: a late successful domain commit may reference them.
export function createDevelopmentApplications({ storage, readSnapshot, credentials, files, guestTicket, adminTicket, teacherTicket }: {
  storage: Pick<SnapshotPersistence, 'compareAndSwap'>;
  readSnapshot: () => Promise<DomainSnapshot>;
  credentials: Pick<StorageAdapter, 'getItem' | 'setItem'>;
  files: SubmittedEvidenceStore;
  guestTicket: () => string | null;
  adminTicket: () => { userId: string; token: string } | null;
  teacherTicket?: () => TeacherEvidenceTicket | null;
}): DevelopmentApplications {
  let submitting = false;
  const ensureGuest = (ticket: string) => { if (guestTicket() !== ticket) throw new Error('Your session changed. Sign out before continuing.'); };
  return {
    ...createTeacherEvidenceService({storage,readSnapshot,files,adminTicket,teacherTicket}),
    async submit(draft, password) {
      const ticket = guestTicket(); if (!ticket || submitting) throw new Error('Sign out or wait for the current submission.');
      submitting = true;
      try {
        const first = draft.first.trim(), last = draft.last.trim(), email = emailKey(draft.email), qualification = draft.qualification.trim();
        const evidence = [...draft.files];
        if([draft.phone,draft.ieltsBand,draft.certificateType,draft.experience].some(v=>v!==undefined&&typeof v!=='string'))throw new Error('Check the additional application details.');
        if(draft.ieltsBand?.trim()&&!/^(?:[0-8](?:\.0|\.5)?|9(?:\.0)?)$/.test(draft.ieltsBand.trim()))throw new Error('IELTS band must be between 0 and 9 in half-band increments.');
        if (!first || !last || !qualification || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Complete your name, email and qualifications.');
        if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) throw new Error('Use at least 8 characters, a letter and a number.');
        if (!validFiles(evidence)) throw new Error('Attach at least one valid certificate or evidence file.');
        const hash = await hashPassword(password);
        const snapshot = await readSnapshot(); ensureGuest(ticket);
        if (snapshot.users.some(u => u.email && emailKey(u.email) === email) || snapshot.registrations.some(r => emailKey(r.email) === email) || snapshot.applications.some(a => emailKey(a.email) === email)) throw new Error('An account or application already uses this email address. Check your application status.');
        const userId = 'development:teacher:' + crypto.randomUUID();
        const applicationId = 'development:application:' + crypto.randomUUID();
        if (snapshot.users.some(u => u.id === userId) || snapshot.applications.some(a => a.id === applicationId) || credentials.getItem(credentialKey(userId)) !== null) throw unavailable();
        // Complete both prerequisite writes before the single domain commit.
        await files.save(applicationId, evidence); ensureGuest(ticket);
        credentials.setItem(credentialKey(userId), hash);
        if (credentials.getItem(credentialKey(userId)) !== hash) throw unavailable();
        ensureGuest(ticket);
        const createdAt = Date.now();
        snapshot.users.push({ id: userId, name: `${first} ${last}`, email, role: 'teacher', status: 'pending', label: 'Teacher / Volunteer', profile: { shortName: first, joinedAt: createdAt, details:{...(draft.phone?.trim()?{bandupContactPhone:draft.phone.trim().slice(0,40)}:{}),...(draft.ieltsBand?.trim()?{IELTS:draft.ieltsBand.trim().slice(0,20)}:{}),...(draft.certificateType?.trim()?{Certificate:draft.certificateType.trim().slice(0,120)}:{}),...(draft.experience?.trim()?{bandupProfileBio:draft.experience.trim().slice(0,1000)}:{})} }, createdAt });
        snapshot.applications.push({ id: applicationId, ownerId: userId, first, last, email, qualification, status: 'pending', submittedAt: createdAt, evidence: `local-evidence:${applicationId}` });
        const result = await storage.compareAndSwap(snapshot.revision, snapshot);
        if (!result.ok) throw unavailable();
        // Do not report a successful operation to a different session.
        ensureGuest(ticket);
      } finally { submitting = false; }
    },
    async status(email, password) {
      const ticket = guestTicket(); if (!ticket) throw new Error('Sign out to check your application status.');
      const snapshot = await readSnapshot(); ensureGuest(ticket);
      const users = snapshot.users.filter(u => u.email === emailKey(email) && isRegisteredTeacher(u.id) && u.role === 'teacher');
      const user = users.length === 1 ? users[0] : undefined;
      if (!user || !linkedTeacherApplication(snapshot, user) || !await matchesRegisteredPassword(user, password, credentials)) throw new Error('The application or password could not be verified.');
      const latest = await readSnapshot(); ensureGuest(ticket);
      const current = latest.users.find(u => u.id === user.id && u.email === user.email && u.role === 'teacher');
      const app = current && linkedTeacherApplication(latest, current);
      if (!app || app.status === 'unknown') throw unavailable();
      return { status: app.status, submittedAt: app.submittedAt, decidedAt: app.decidedAt, decisionReason: app.decisionReason };
    },
    async evidence(id) {
      const ticket = adminTicket(); if (!ticket || !isDevelopmentApplication(id)) throw new Error('Evidence is unavailable.');
      const authorize = async () => {
        const snapshot = await readSnapshot(); const current = adminTicket();
        const admin = snapshot.users.find(u => u.id === ticket.userId && u.role === 'admin' && u.status === 'active');
        const app = snapshot.applications.find(a => a.id === id && a.evidence === `local-evidence:${id}`);
        if (!admin || !app || !current || current.token !== ticket.token || current.userId !== ticket.userId) throw new Error('Evidence is unavailable.');
      };
      await authorize(); const evidence = await files.read(id); await authorize();
      if (!validFiles(evidence)) throw new Error('The saved evidence is unavailable or needs review.');
      return evidence;
    },
  };
}
