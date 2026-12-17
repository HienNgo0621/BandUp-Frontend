import { useCallback, useEffect, useRef, useState } from 'react';
import { useRepositoryAccess } from '../contexts/RepositoryIntegrationContext';
import { failure, type DomainError, type Result } from '../services/domain/contracts';
import type { Revisioned, WorkspaceReads } from '../services/repositories/revisionAccess';

export type RepositoryQueryState<T> = { status: 'loading' } | { status: 'error'; error: DomainError } |
  { status: 'ready'; value: Revisioned<T> };

/** Request generations are local to a mounted account tree. No global cache. */
export function useRepositoryQuery<T>(select: (reads: WorkspaceReads) => Promise<Result<Revisioned<T>>>, enabled = true) {
  const access = useRepositoryAccess();
  const [state, setState] = useState<RepositoryQueryState<T>>({ status: 'loading' });
  const active = useRef(false); const request = useRef(0); const revision = useRef(-1);
  const refresh = useCallback(async () => {
    const generation = ++request.current;
    if (active.current) setState({ status: 'loading' });
    let result: Result<Revisioned<T>>;
    try { result = await select(access.reads); }
    catch { result = failure('not-ready', 'Your information could not be loaded. Please try again.', true); }
    if (!active.current || generation !== request.current) return;
    if (!result.ok) { setState({ status: 'error', error: result.error }); return; }
    if (result.value.revision < revision.current) {
      setState({ status: 'error', error: { code: 'conflict', message: 'Your saved data changed. Refresh before trying again.', retryable: true } });
      return;
    }
    revision.current = result.value.revision;
    setState({ status: 'ready', value: result.value });
  }, [access, select]);
  const acceptCommit = useCallback((value: Revisioned<T>) => {
    if (!active.current || value.revision < revision.current) return;
    // Do not cancel a refresh that may already be reading a later commit.
    // Its response still has to meet the monotonic revision check above.
    revision.current = value.revision;
    setState({ status: 'ready', value });
  }, []);
  useEffect(() => {
    if (!enabled) return;
    active.current = true; void refresh();
    const stop = access.repositories.subscribe(() => { void refresh(); });
    return () => { active.current = false; ++request.current; stop(); };
  }, [access, enabled, refresh]);
  return { state, refresh, acceptCommit };
}
