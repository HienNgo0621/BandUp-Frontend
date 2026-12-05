import type { DomainSnapshot } from '../services/domain/schema';
import type { SnapshotPersistence } from '../services/storage/snapshotPersistence';
import type { StorageAdapter } from '../services/storage/localStorageService';
import type { User } from '../types/user';
import { hashPassword, verifyPassword } from '../services/auth/passwordService';

// Local development only. Never a replacement for server-side authentication.
const PREFIX = 'development:student:';
export const credentialKey = (id: string) => `bandup-development-credential:${id}`;
export const isRegisteredStudent = (id: string) => /^development:student:[a-f0-9-]{36}$/.test(id);
export const isRegisteredTeacher = (id: string) => /^development:teacher:[a-f0-9-]{36}$/.test(id);
export function linkedTeacherApplication(snapshot: DomainSnapshot, user: User) {
  if (!isRegisteredTeacher(user.id) || user.role !== 'teacher' || !user.email) return undefined;
  const matches = snapshot.applications.filter(a => a.ownerId === user.id);
  return matches.length === 1 && matches[0].email === user.email && /^development:application:[a-f0-9-]{36}$/.test(matches[0].id) ? matches[0] : undefined;
}
const emailKey = (s: string) => s.trim().toLowerCase();
export interface RegistrationInput { first: string; last: string; email: string; password: string }
export interface DevelopmentAccounts {
  register(input: RegistrationInput): Promise<void>;
  activate(email: string, password: string): Promise<void>;
}
export function linkedRegistration(snapshot: DomainSnapshot, user: User) {
  if (!isRegisteredStudent(user.id) || user.role !== 'student' || !user.email) return undefined;
  const matches = snapshot.registrations.filter(r => r.id === user.id);
  return matches.length === 1 && matches[0].email === user.email ? matches[0] : undefined;
}
export async function matchesRegisteredPassword(user: User, password: string, credentials: Pick<StorageAdapter, 'getItem'>) {
  if (!(isRegisteredStudent(user.id) && user.role === 'student') && !(isRegisteredTeacher(user.id) && user.role === 'teacher')) return false;
  try {
    const hash = credentials.getItem(credentialKey(user.id));
    return !!hash && await verifyPassword(password, hash);
  } catch { return false; }
}
export function createDevelopmentAccounts({ storage, readSnapshot, credentials, guestAllowed }: {
  storage: Pick<SnapshotPersistence, 'compareAndSwap'>;
  readSnapshot: () => Promise<DomainSnapshot>;
  credentials: Pick<StorageAdapter, 'getItem' | 'setItem'>;
  guestAllowed: () => boolean;
}): DevelopmentAccounts {
  let busy = false;
  async function run(action: () => Promise<void>) {
    if (busy || !guestAllowed()) throw new Error('Sign out before continuing, or wait for the current request.');
    busy = true; try { await action(); } finally { busy = false; }
  }
  function ensureGuest() { if (!guestAllowed()) throw new Error('Your session changed. Try again after signing out.'); }
  async function commit(snapshot: DomainSnapshot) {
    ensureGuest();
    const result = await storage.compareAndSwap(snapshot.revision, snapshot);
    if (!result.ok) throw new Error('Your account changes could not be confirmed. Check your account before retrying.');
  }
  return {
    register: input => run(async () => {
      const first = input.first.trim(), last = input.last.trim(), email = emailKey(input.email);
      if (!first || !last || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter your name and a valid email address.');
      if (input.password.length < 8 || !/[A-Za-z]/.test(input.password) || !/\d/.test(input.password)) throw new Error('Use at least 8 characters, a letter and a number.');
      const digest = await hashPassword(input.password);
      const snapshot = await readSnapshot(); ensureGuest();
      if (snapshot.users.some(u => u.email && emailKey(u.email) === email) || snapshot.registrations.some(r => emailKey(r.email) === email)) throw new Error('An account already uses this email address.');
      const id = PREFIX + crypto.randomUUID(), createdAt = Date.now();
      if (snapshot.users.some(u => u.id === id) || snapshot.registrations.some(r => r.id === id) || credentials.getItem(credentialKey(id)) !== null) throw new Error('Could not allocate a new account. Try again.');
      // Credential-first: a failed or uncertain domain commit may leave an unused
      // hash. It cannot sign in without a corresponding linked domain account.
      // Never delete it on ambiguous commit, and never put it in a snapshot journal.
      credentials.setItem(credentialKey(id), digest);
      if (credentials.getItem(credentialKey(id)) !== digest) throw new Error('The development credential could not be saved.');
      snapshot.users.push({ id, name: `${first} ${last}`, email, role: 'student', status: 'pending', label: 'Learner', profile: { shortName: first, joinedAt: createdAt }, createdAt });
      snapshot.registrations.push({ id, first, last, email, status: 'pending_verification', createdAt });
      await commit(snapshot);
    }),
    activate: (identifier, password) => run(async () => {
      const email = emailKey(identifier), snapshot = await readSnapshot();
      const users = snapshot.users.filter(u => u.email === email && isRegisteredStudent(u.id));
      const user = users.length === 1 ? users[0] : undefined;
      const registration = user && linkedRegistration(snapshot, user);
      if (!user || !registration || !await matchesRegisteredPassword(user, password, credentials)) throw new Error('The account or password could not be verified.');
      ensureGuest();
      if (user.status === 'active' && registration.status === 'verified') return;
      if (user.status !== 'pending' || registration.status !== 'pending_verification') throw new Error('This account cannot be activated.');
      // Explicit simulated verification, NOT evidence of email ownership.
      user.status = 'active'; registration.status = 'verified';
      await commit(snapshot);
    }),
  };
}
