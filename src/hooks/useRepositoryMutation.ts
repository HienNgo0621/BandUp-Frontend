import { useEffect, useRef, useState } from 'react';
import { failure, type Commit, type DomainError, type Result } from '../services/domain/contracts';

/** A mounted account owns feedback, while storage owns committed operations. */
export function useRepositoryMutation<I, T>(write: (intent: I, operationId: string) => Promise<Result<Commit<T>>>,
  accept: (commit: Commit<T>, intent: I) => void) {
  const active = useRef(false); const busy = useRef(false);
  const [pending, setPending] = useState(false); const [error, setError] = useState<DomainError | null>(null);
  const [saved, setSaved] = useState(false); const [intent, setIntent] = useState<I | null>(null);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  async function run(next: I) {
    if (!active.current || busy.current) return;
    busy.current = true; setPending(true); setError(null); setSaved(false); setIntent(next);
    let result: Result<Commit<T>>;
    try { result = await write(next, crypto.randomUUID()); }
    catch { result = failure('storage-write-failed', 'Your changes could not be saved. Please try again.', true); }
    busy.current = false;
    if (!active.current) return;
    setPending(false);
    if (!result.ok) { setError(result.error); return; }
    accept(result.value, next); setSaved(true); setIntent(null);
  }
  return { pending, error, saved, intent, run,
    clear: () => { if (!busy.current) { setError(null); setSaved(false); setIntent(null); } } };
}
