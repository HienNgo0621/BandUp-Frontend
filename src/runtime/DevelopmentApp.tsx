import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RouterProvider } from 'react-router-dom';
import { router } from '../app/router';
import { AuthContext } from '../contexts/AuthContext';
import { AppDataContext, type AppDataContextValue } from '../contexts/AppDataContext';
import { RepositoryIntegrationProvider } from '../contexts/RepositoryIntegrationContext';
import { ToastProvider } from '../components/ui/Toast';
import { createSnapshotPersistence, SNAPSHOT_KEYS, type SnapshotPersistence } from '../services/storage/snapshotPersistence';
import { containsCredentials, inspectSnapshot, serializeSnapshot } from '../services/storage/snapshotCodec';
import { LEGACY_LOCAL_STORAGE_KEYS, STORAGE_KEYS } from '../services/storage/storageKeys';
import { createMockRepositoryAccess, type RepositoryAccessFactory } from '../services/repositories/revisionAccess';
import type { DomainSnapshot } from '../services/domain/schema';
import type { AuthResult, AuthSession } from '../types/auth';
import { accountView } from '../services/repositories/projections';
import { createDevelopmentFixture, findDevUser, developmentShellData, sessionUser } from './developmentData';
import { DEVELOPMENT_ORIGINS, developmentRequested, developmentOrigin } from './developmentMode';
import { createDevelopmentAccounts, isRegisteredStudent, linkedRegistration, isRegisteredTeacher, credentialKey, linkedTeacherApplication } from './developmentAccounts';
import { DevelopmentAccountContext } from './DevelopmentAccountContext';
import { DevelopmentApplicationContext } from './DevelopmentApplicationContext';
import { createDevelopmentApplications } from './developmentApplications';
import { submittedEvidenceStore } from '../services/auth/applicationDraft';
import { createAccountSecurity, verifyDevelopmentPassword } from './accountSecurity';
import { AccountSecurityContext } from './AccountSecurityContext';

const SESSION = 'bandup_dev_v2_session';
const DEV_KEYS = { canonical: 'bandup_dev_v2_data', journal: 'bandup_dev_v2_journal', candidate: 'bandup_dev_v2_candidate', sourceBackup: 'bandup_dev_v2_source', provenance: 'bandup_dev_v2_initialized' };
const forbidden = () => false;
let storage: SnapshotPersistence | undefined;
let boot: Promise<DomainSnapshot> | undefined;
function getStorage() {
  if (!developmentRequested() || !developmentOrigin()) throw new Error('Wrong development origin.');
  return storage ??= createSnapshotPersistence({ keys: DEV_KEYS, storage: () => window.localStorage,
    listen: notify => { const listener = (event: StorageEvent) => { if (event.storageArea === window.localStorage) notify(event.key); }; window.addEventListener('storage', listener); return () => window.removeEventListener('storage', listener); } });
}
async function readCurrent(s: SnapshotPersistence): Promise<DomainSnapshot> {
  const raw = await s.read();
  if (!raw.ok || raw.value === null) throw new Error('Saved development data is unavailable.');
  const encoded = serializeSnapshot(raw.value);
  if (!encoded.ok) throw new Error('Saved development data could not be verified.');
  const checked = inspectSnapshot(encoded.value);
  if (!checked.ok || checked.value.version !== 2 || containsCredentials(checked.value.value)) throw new Error('Saved development data needs review.');
  return checked.value.snapshot;
}
function initialize(): Promise<DomainSnapshot> {
  if (boot) return boot;
  boot = (async () => {
    const s = getStorage();
    // Never import or replace an existing v1 or legacy store, even at this origin.
    if ([...LEGACY_LOCAL_STORAGE_KEYS, STORAGE_KEYS.migration, ...Object.values(SNAPSHOT_KEYS)].some(key => window.localStorage.getItem(key) !== null)) throw new Error('Existing legacy data found. No initialization was performed.');
    const raw = window.localStorage.getItem(DEV_KEYS.canonical);
    if (raw !== null) await readCurrent(s);
    const result = await s.initialize(createDevelopmentFixture);
    if (!result.ok || result.value.state === 'migration-pending') throw new Error('Development storage is not ready. No automatic repair will be attempted.');
    return readCurrent(s);
  })();
  // Only share an in-flight boot (including React StrictMode). Reopening rereads storage.
  void boot.then(() => { boot = undefined; }, () => { boot = undefined; });
  return boot;
}
function loadSession(): AuthSession | null {
  try {
    const raw = window.sessionStorage.getItem(SESSION); if (!raw) return null;
    const s = JSON.parse(raw) as Partial<AuthSession> | null;
    return s && typeof s.userId === 'string' && (s.role === 'student' || s.role === 'teacher' || s.role === 'admin') && typeof s.issuedAt === 'number' && Number.isFinite(s.issuedAt) ? { userId: s.userId, role: s.role, issuedAt: s.issuedAt } : null;
  } catch { return null; }
}
function DevelopmentBody({ initial }: { initial: DomainSnapshot }) {
  const s = getStorage();
  const [snapshot, setSnapshot] = useState(initial);
  const [session, setSession] = useState<AuthSession | null>(loadSession);
  const [problem, setProblem] = useState('');
  const [sessionProblem, setSessionProblem] = useState('');
  const generation = useRef(0);
  const request = useRef(0);
  const mounted = useRef(false);
  const user = useMemo(() => sessionUser(snapshot, session), [snapshot, session]);
  const guest = useRef(!session); guest.current = !session;
  const accounts = useMemo(() => createDevelopmentAccounts({ storage: s, readSnapshot: () => readCurrent(s),
    credentials: window.localStorage, guestAllowed: () => mounted.current && guest.current && loadSession() === null }), [s]);
  const applications = useMemo(() => createDevelopmentApplications({ storage: s, readSnapshot: () => readCurrent(s), credentials: window.localStorage, files: submittedEvidenceStore,
    guestTicket: () => mounted.current && guest.current && loadSession() === null ? String(generation.current) : null,
    teacherTicket: () => {
      const active=loadSession();
      return mounted.current&&!guest.current&&active?.role==='teacher'?{userId:active.userId,token:JSON.stringify([generation.current,active.userId,active.issuedAt])}:null;
    },
    adminTicket: () => {
      const active = loadSession();
      return mounted.current && !guest.current && active?.role === 'admin' ? { userId: active.userId, token: JSON.stringify([generation.current, active.userId, active.issuedAt]) } : null;
    },
  }), [s]);
  const security = useMemo(() => createAccountSecurity({ readSnapshot:()=>readCurrent(s), credentials:window.localStorage,
    ticket:()=>{const active=loadSession();return mounted.current&&!guest.current&&active?{session:active,generation:generation.current}:null;}
  }),[s]);
  const refresh = useCallback(() => {
    const id = ++request.current;
    void readCurrent(s).then(value => {
      if (!mounted.current || id !== request.current) return;
      setSnapshot(old => value.revision >= old.revision ? value : old); setProblem('');
    }, () => { if (mounted.current && id === request.current) setProblem('Saved development data is unavailable. Reload to verify it again.'); });
  }, [s]);
  useEffect(() => { mounted.current = true; const stop = s.subscribe(refresh); refresh(); return () => { mounted.current = false; ++request.current; ++generation.current; stop(); }; }, [s, refresh]);
  const logout = useCallback(() => {
    ++generation.current; setSession(null); setSessionProblem('');
    try { window.sessionStorage.removeItem(SESSION); if (window.sessionStorage.getItem(SESSION) !== null) throw new Error(); }
    catch { setSessionProblem('The browser could not clear the development session. Close this tab before signing in again.'); }
  }, []);
  useEffect(() => { if (session && !user) logout(); }, [session, user, logout]);
  const login = useCallback(async (identifier: string, password: string): Promise<AuthResult> => {
    const token = ++generation.current;
    try {
      let current = await readCurrent(s);
      if (!mounted.current || token !== generation.current) return { ok: false, reason: 'unavailable' };
      const original = findDevUser(current, identifier);
      if (!original) return { ok: false, reason: 'not-found' };
      const credential = window.localStorage.getItem(credentialKey(original.id));
      if (!await verifyDevelopmentPassword(original, password, window.localStorage)) return { ok: false, reason: 'invalid-credentials' };
      current = await readCurrent(s);
      if (!mounted.current || token !== generation.current) return { ok: false, reason: 'unavailable' };
      const account = findDevUser(current, identifier);
      if (!account || account.id !== original.id || account.role !== original.role || window.localStorage.getItem(credentialKey(original.id)) !== credential) return { ok: false, reason: 'unavailable' };
      if (isRegisteredStudent(account.id) && linkedRegistration(current, account)?.status !== 'verified') return { ok: false, reason: 'pending' };
      if (isRegisteredTeacher(account.id) && linkedTeacherApplication(current, account)?.status !== 'approved') return { ok: false, reason: 'pending' };
      if (account.status === 'pending') return { ok: false, reason: 'pending' };
      if (!['active', 'muted'].includes(account.status)) return { ok: false, reason: 'blocked' };
      const next = { userId: account.id, role: account.role, issuedAt: Date.now() };
      const raw = JSON.stringify(next); window.sessionStorage.setItem(SESSION, raw);
      if (window.sessionStorage.getItem(SESSION) !== raw) return { ok: false, reason: 'unavailable' };
      setSnapshot(old => current.revision >= old.revision ? current : old); setSession(next); setSessionProblem('');
      return { ok: true, user: accountView(account), session: next };
    } catch { return { ok: false, reason: 'unavailable' }; }
  }, [s]);
  const createAccess = useCallback<RepositoryAccessFactory>(resolvePrincipal => ({ ...createMockRepositoryAccess({ storage: s, resolvePrincipal, enableMutationWorkflows: true, enableAttemptWorkflows: true }), runtimeEnabled: true }), [s]);
  const data = useMemo(() => developmentShellData(snapshot, user), [snapshot, user]);
  const context = useMemo<AppDataContextValue>(() => ({ data, users: data.users, questionBank: data.questionBank, notifications: data.notifications,
    notificationVersion: snapshot.revision, updateUser: forbidden, replaceQuestionBank: forbidden, markNotificationRead: forbidden, markAllNotificationsRead: forbidden, refresh }), [data, snapshot.revision, refresh]);
  if (problem) return <main role="alert" style={{ padding: 24 }}>{problem} <button className="btn b4" onClick={refresh}>Try again</button></main>;
  return <ToastProvider><AuthContext.Provider value={{ user, role: user?.role ?? 'guest', isAuthenticated: !!user, login, logout }}>
    <RepositoryIntegrationProvider createAccess={createAccess}><AppDataContext.Provider value={context}>
      {sessionProblem && <p role="alert">{sessionProblem}</p>}<DevelopmentAccountContext.Provider value={accounts}><DevelopmentApplicationContext.Provider value={applications}><AccountSecurityContext.Provider value={security}><RouterProvider router={router}/></AccountSecurityContext.Provider></DevelopmentApplicationContext.Provider></DevelopmentAccountContext.Provider>
    </AppDataContext.Provider></RepositoryIntegrationProvider>
  </AuthContext.Provider></ToastProvider>;
}
function DevelopmentBoot() {
  const [state, setState] = useState<DomainSnapshot | null>(null);
  const [error, setError] = useState('');
  useEffect(() => { let active = true; void initialize().then(value => { if (active) setState(value); }, () => { if (active) setError('Development data could not be initialized safely. No legacy data was imported.'); }); return () => { active = false; }; }, []);
  return state ? <DevelopmentBody initial={state}/> : <main style={{ padding: 24 }}><p role={error ? 'alert' : 'status'}>{error || 'Preparing BandUp…'}</p></main>;
}
export function DevelopmentApp() {
  if (!developmentRequested() || !developmentOrigin()) return <main style={{ padding: 24 }} role="alert">The isolated development runtime must be started explicitly at {DEVELOPMENT_ORIGINS.join(' or ')}. No saved data has been opened.</main>;
  return <DevelopmentBoot/>;
}
