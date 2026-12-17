import { useEffect, useRef, useState } from 'react';
import { failure, type DomainError, type Result } from '../services/domain/contracts';

export function useApiAction() {
  const active = useRef<AbortController | null>(null);
  const [pending,setPending] = useState(false);
  const [error,setError] = useState<DomainError>();
  useEffect(()=>()=>active.current?.abort(),[]);

  async function run<T>(action:(signal:AbortSignal)=>Promise<Result<T>>, onSuccess: (value:T)=>void) {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setPending(true);
    setError(undefined);
    try {
      let result: Result<T>;
      try { result=await action(controller.signal); }
      catch { result=failure('not-ready','The operation could not be confirmed.'); }
      if (controller.signal.aborted) return;
      if (result.ok) onSuccess(result.value);
      else if (result.error.code!=='request-cancelled') setError(result.error);
    } finally {
      active.current = null;
      if (!controller.signal.aborted) setPending(false);
    }
  }

  return { pending,error,run,clear:()=>setError(undefined) };
}
