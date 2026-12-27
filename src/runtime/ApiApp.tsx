import {AccountSecurityContext} from './AccountSecurityContext';
import {pr12,noContent} from '../services/adapters/common';
import { useEffect, useRef, useState } from 'react';
import { RouterProvider } from 'react-router-dom';
import { router } from '../app/router';
import { Button } from '../components/ui/Button';
import { LoadingIndicator } from '../components/ui/LoadingIndicator';
import { Feedback } from '../components/ui/Feedback';
import { ToastProvider } from '../components/ui/Toast';
import { AuthContext } from '../contexts/AuthContext';
import { RepositoryIntegrationProvider } from '../contexts/RepositoryIntegrationContext';
import { apiAuthErrorMessage, createApiAuthService } from '../services/auth/apiAuthService';
import { failure, type DomainError, type Result } from '../services/domain/contracts';
import { createApiTransport, isSessionExpired } from '../services/http/apiTransport';
import type { HttpTransport } from '../services/http/httpTransport';
import { createApiRepositoryAccessFactory } from '../services/repositories/provider';
import type { AuthContextValue } from '../types/auth';
import type { User } from '../types/user';

type Session =
  | { status: 'checking' }
  | { status: 'error'; error: DomainError }
  | { status: 'ready'; user: User | null; expired?: boolean };

async function signIn(transport: HttpTransport, email: string, password: string): Promise<Result<User>> {
  const auth = createApiAuthService(transport);
  const login = await auth.login(email, password);
  if (!login.ok) return login;
  const profile = await auth.me();
  if (!profile.ok) return profile;
  return login.value.id === profile.value.id
    ? profile
    : failure('invalid-state', 'The active account changed. Please sign in again.');
}

export function ApiApp({ baseUrl }: { baseUrl: string }) {
  const [session, setSession] = useState<Session>({ status: 'checking' });
  const [retry, setRetry] = useState(0);
  const [logoutPending, setLogoutPending] = useState(false);
  const logoutInProgress = useRef(false);
  const profileInProgress = useRef(false);
  const [logoutError, setLogoutError] = useState<DomainError | null>(null);
  const [registrationWarning, setRegistrationWarning] = useState(false);
  const [connection] = useState(() => {
    const transport = createApiTransport({
      baseUrl,
      onSessionExpired: () => setSession(current => current.status === 'ready' && current.user
        ? { status: 'ready', user: null, expired: true }
        : current),
    });
    if (!transport.ok) return transport;
    return { ok: true as const, transport: transport.value, createAccess: createApiRepositoryAccessFactory(transport.value,profile=>setSession(current=>current.status==='ready'&&current.user?.id===profile.id?{...current,user:profile}:current)) };
  });

  useEffect(() => {
    if (!connection.ok) return;
    const controller = new AbortController();
    void createApiAuthService(connection.transport).me(controller.signal).then(result => {
      if (controller.signal.aborted) return;
      if (result.ok) setSession({ status: 'ready', user: result.value });
      else if (isSessionExpired(result.error)) setSession({ status: 'ready', user: null });
      else setSession({ status: 'error', error: result.error });
    });
    return () => controller.abort();
  }, [connection, retry]);

  if (!connection.ok) {
    return <main className="public-container public-section">
      <h1>API configuration error</h1>
      <Feedback tone="error">{connection.error.message}</Feedback>
    </main>;
  }

  if (session.status !== 'ready') {
    return <main className="public-container public-section">
      {session.status === 'checking' ? <LoadingIndicator label="Checking your session…"/> : <>
        <Feedback tone="error">Unable to check your session. {apiAuthErrorMessage(session.error)}</Feedback>
        <Button variant="outline" onClick={() => {
          setSession({ status: 'checking' });
          setRetry(current => current + 1);
        }}>Check session again</Button>
      </>}
    </main>;
  }

  const { user } = session;
  const { transport } = connection;
  const confirmUser = (profile: User) => {
    setLogoutError(null);
    setRegistrationWarning(false);
    setSession({ status: 'ready', user: profile });
  };
  const auth: AuthContextValue = {
    user, role: user?.role ?? 'guest', isAuthenticated: Boolean(user), logoutPending,
    async updateDisplayName(name, signal) {
      if (!user) return failure('unauthenticated', 'Please sign in to continue.');
      if (logoutInProgress.current || profileInProgress.current) return failure('not-ready', 'Another account request is in progress.');
      profileInProgress.current = true;
      try {
        const result = await createApiAuthService(transport).updateDisplayName(name, signal);
        if (!result.ok) return result;
        if (result.value.id !== user.id || result.value.role !== user.role) {
          return failure('invalid-state', 'The active account changed. Please reload the page.');
        }
        if (!logoutInProgress.current) {
          setSession(current => current.status === 'ready' && current.user?.id === user.id && current.user.role === user.role
            ? { ...current, user: result.value }
            : current);
        }
        return result;
      } finally {
        profileInProgress.current = false;
      }
    },
    async login(email, password) {
      const result = await transport.changeSession(http => signIn(http, email, password));
      if (!result.ok) return {
        ok: false, reason: result.error.backend?.code === 'ACCOUNT_DEACTIVATED' ? 'blocked' : result.error.backend?.code === 'INVALID_CREDENTIALS' ? 'invalid-credentials' : 'unavailable', error: result.error,
      };
      confirmUser(result.value);
      return { ok: true, user: result.value, session: { userId: result.value.id, role: result.value.role, issuedAt: Date.now() } };
    },
    async register(email, password, displayName) {
      let created = false;
      let nameUnconfirmed = false;
      const result = await transport.changeSession(async http => {
        const service = createApiAuthService(http);
        const registration = await service.register(email, password);
        if (!registration.ok) return registration;
        created = true;
        const profile = await signIn(http, email, password);
        if (!profile.ok || !displayName?.trim()) return profile;
        if (registration.value.id!==profile.value.id || registration.value.role!==profile.value.role) {
          return failure('invalid-state','The active account changed. Please sign in again.');
        }
        const updated=await service.updateDisplayName(displayName);
        if (!updated.ok) {
          if (isSessionExpired(updated.error)) return updated;
          nameUnconfirmed=true;
          return profile;
        }
        return updated.value.id===profile.value.id && updated.value.role===profile.value.role
          ? updated : failure('invalid-state','The active account changed. Please sign in again.');
      });
      if (!result.ok) return { ok: false, created, error: result.error };
      confirmUser(result.value);
      setRegistrationWarning(nameUnconfirmed);
      return { ok: true, user: result.value };
    },
    async registerTeacher(email,password,displayName){
      let created=false;
      const result=await transport.changeSession(async http=>{
        const registration=await createApiAuthService(http).registerTeacher(email,password,displayName);
        if(!registration.ok)return registration;
        created=true;
        const profile=await signIn(http,email,password);
        if(profile.ok&&(profile.value.id!==registration.value.id||profile.value.role!=='teacher'))return failure('invalid-state','The active account changed. Sign in again.');
        return profile;
      });
      if(!result.ok)return {ok:false,created,error:result.error};
      confirmUser(result.value);return {ok:true,user:result.value};
    },
    async refreshProfile(){
      const result=await createApiAuthService(transport).me();
      if(result.ok&&result.value.id===user?.id)setSession(current=>current.status==='ready'&&current.user?.id===result.value.id?{...current,user:result.value}:current);
      return result;
    },
    async logout() {
      if (logoutInProgress.current) return failure('not-ready', 'Sign-out is already in progress.');
      logoutInProgress.current = true;
      setLogoutPending(true);
      setLogoutError(null);
      try {
        const result = await transport.changeSession(http => createApiAuthService(http).logout());
        if (result.ok) {
          setRegistrationWarning(false);
          setSession({ status: 'ready', user: null });
        }
        else setLogoutError(result.error);
        return result;
      } finally {
        logoutInProgress.current = false;
        setLogoutPending(false);
      }
    },
  };

  return <AuthContext.Provider value={auth}>
    <AccountSecurityContext.Provider value={user&&pr12?{async changePassword(current,next){const r=await transport.request({path:'/auth/password',method:'PUT',body:{currentPassword:current,newPassword:next},decode:noContent});if(!r.ok)throw Error(r.error.message);}}:null}>
    <RepositoryIntegrationProvider createAccess={connection.createAccess}>
      <ToastProvider>
        {session.expired && <Feedback tone="info">Your session has expired. Please log in again.</Feedback>}
        {logoutError && <Feedback tone="error">Unable to sign out. {apiAuthErrorMessage(logoutError)}</Feedback>}
        {user && registrationWarning && <Feedback tone="warning">Your account was created. We could not confirm your display name. Check My Account after signing in.</Feedback>}
        <RouterProvider router={router} />
      </ToastProvider>
    </RepositoryIntegrationProvider>
    </AccountSecurityContext.Provider>
  </AuthContext.Provider>;
}
