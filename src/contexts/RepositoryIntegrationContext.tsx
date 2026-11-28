import { createContext, Fragment, useContext, useMemo, useRef, type ReactNode } from 'react';
import { useAuth } from '../hooks/useAuth';
import type { Principal } from '../services/domain/contracts';
import type { RepositoryAccess, RepositoryAccessFactory } from '../services/repositories/revisionAccess';

const RepositoryIntegrationContext = createContext<RepositoryAccess | null>(null);

/** Explicit composition only. Normal App/Auth/AppData providers are unchanged. */
export function RepositoryIntegrationProvider({ createAccess, children }: {
  createAccess: RepositoryAccessFactory; children: ReactNode;
}) {
  const { user } = useAuth();
  const principal = useRef<Principal | null>(null);
  principal.current = user ? { userId: user.id, role: user.role } : null;
  const access = useMemo(() => createAccess(() => principal.current), [createAccess]);
  const identity = JSON.stringify([user?.id ?? null, user?.role ?? 'guest']);
  // Account changes destroy private query/edit state, including A -> B -> A.
  // The former A tree remains unmounted when a new A tree is established.
  return <RepositoryIntegrationContext.Provider value={access}>
    <Fragment key={identity}>{children}</Fragment>
  </RepositoryIntegrationContext.Provider>;
}

export function useOptionalRepositoryAccess() { return useContext(RepositoryIntegrationContext); }
export function useRepositoryAccess() {
  const access = useOptionalRepositoryAccess();
  if (!access) throw new Error('Repository integration requires explicit composition.');
  return access;
}
