import { createContext, Fragment, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useAuth } from '../hooks/useAuth';
import type { Principal } from '../services/domain/contracts';
import type { RepositoryAccess, RepositoryAccessFactory } from '../services/repositories/revisionAccess';
import { Button } from '../components/ui/Button';

const RepositoryIntegrationContext = createContext<RepositoryAccess | null>(null);

/** Recreate repository and UI state whenever the signed-in principal changes. */
export function RepositoryIntegrationProvider({ createAccess, children }: {
  createAccess: RepositoryAccessFactory; children: ReactNode;
}) {
  const { user } = useAuth();
  const principal = useRef<Principal | null>(null);
  principal.current = user ? { userId: user.id, role: user.role } : null;
  const identity = JSON.stringify([user?.id ?? null, user?.role ?? 'guest']);
  const lifetime = useRef({ identity, generation: 0 });
  if (lifetime.current.identity !== identity) lifetime.current = { identity, generation: lifetime.current.generation + 1 };
  const generation = lifetime.current.generation;
  const access = useMemo(() => {
    const isCurrent = () => lifetime.current.generation === generation;
    return createAccess(() => isCurrent() ? principal.current : null, isCurrent);
  }, [createAccess, generation]);
  // Account changes destroy private query/edit state, including A -> B -> A.
  // The former A tree remains unmounted when a new A tree is established.
  return <RepositoryIntegrationContext.Provider value={access}>
    <Fragment key={identity}>{access.apiTransport ? children : <PrincipalBoundary access={access} authenticated={Boolean(user)}>{children}</PrincipalBoundary>}</Fragment>
  </RepositoryIntegrationContext.Provider>;
}

function PrincipalBoundary({ access, authenticated, children }: { access: RepositoryAccess; authenticated: boolean; children: ReactNode }) {
  const [problem, setProblem] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true; let request = 0;
    async function validate() {
      const current = ++request;
      if (!authenticated) return;
      try {
        const result = await access.repositories.users.me();
        if (active && current === request) setProblem(result.ok ? null : result.error.message);
      } catch { if (active && current === request) setProblem('Your account could not be verified. Please try again.'); }
    }
    void validate(); const stop = access.repositories.subscribe(() => { void validate(); });
    return () => { active = false; ++request; stop(); };
  }, [access, authenticated, retry]);
  return problem ? <><p role="alert">{problem}</p><Button variant="outline" onClick={() => setRetry((n) => n + 1)}>Verify account again</Button></> : <>{children}</>;
}

export function useOptionalRepositoryAccess() { return useContext(RepositoryIntegrationContext); }
export function useRepositoryAccess() {
  const access = useOptionalRepositoryAccess();
  if (!access) throw new Error('Repository integration requires explicit composition.');
  return access;
}
