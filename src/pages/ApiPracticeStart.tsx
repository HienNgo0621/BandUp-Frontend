import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { Feedback } from '../components/ui/Feedback';
import { useRepositoryAccess } from '../contexts/RepositoryIntegrationContext';
import { useAuth } from '../hooks/useAuth';
import type { ObjectiveSkill } from '../services/domain/objectivePractice';
import type { CatalogueTestDetail } from '../services/domain/practiceCatalogue';
import { practiceUuid, type AttemptTarget } from '../services/domain/practiceAttempt';
import { readPracticePointer, writePracticePointer, type PracticePointer } from '../services/storage/practiceAttemptDraft';
import { apiAttemptLocation, studentPracticePath } from './practiceAttemptRoutes';

export function ApiPracticeStart({ id, title, skill, questionCount, test, compact = false }: {
  id: string; title: string; skill: ObjectiveSkill; questionCount: number; test?: CatalogueTestDetail; compact?: boolean;
}) {
  const { user } = useAuth();
  const { practiceAttempts } = useRepositoryAccess();
  const location = useLocation();
  const navigate = useNavigate();
  const [minutes, setMinutes] = useState(test?.timeLimit.default ?? 0);
  const target: AttemptTarget = test ? { mode: 'TEST', id, skill, timeLimitMinutes: minutes } : { mode: 'SECTION', id, skill };
  const [pointer, setPointer] = useState<PracticePointer | null>(() => user?.role === 'student' ? readPracticePointer(user.id, target) : null);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const locking = useRef(false);
  const active = useRef(false);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  if (!user) return compact ? <Button size="sm" onClick={()=>window.dispatchEvent(new CustomEvent('guest-lock', {
    detail: { title, verb: 'start this exercise' },
  }))}>Start</Button> : <Link className="btn b1" to="/login" state={{ from: { pathname: studentPracticePath(skill), search: location.search } }}>Log in to start</Link>;
  if (user.role !== 'student' || !practiceAttempts) return compact
    ? <Button size="sm" disabled title="Practice attempts require a Student account">Start</Button>
    : <Feedback tone="info">Practice attempts are available for Student accounts.</Feedback>;
  const userId = user.id;
  const min = skill === 'Reading' ? 50 : 30;
  const limits = test ? [50, 55, 60, 65, 70].map(value => value - 50 + min)
    .filter(value => value >= test.timeLimit.min && value <= test.timeLimit.max && (value - test.timeLimit.min) % test.timeLimit.step === 0) : [];
  const valid = practiceUuid.test(id) && questionCount > 0 && (!test || (test.parts.length > 0 && limits.includes(minutes)));

  function remember(next: PracticePointer | null) {
    writePracticePointer(userId, target, next);
    if (active.current) setPointer(next);
  }
  async function start() {
    if (!practiceAttempts || !valid || locking.current || pointer || readPracticePointer(userId, target)) return;
    locking.current = true;
    setBusy(true);
    setError(undefined);
    remember({ pending: true });
    try {
      const result = await practiceAttempts.start(target);
      if (result.ok) {
        remember({ attemptId: result.value.id });
        if (active.current) navigate(apiAttemptLocation(skill, result.value.id), { state: { title, catalogueId: id } });
      } else {
        if (result.error.code === 'validation' || [400, 401, 403, 404].includes(result.error.status ?? 0)) remember(null);
        if (active.current) setError(result.error.message);
      }
    } catch {
      if (active.current) setError('The start could not be verified.');
    } finally { locking.current = false; if (active.current) setBusy(false); }
  }

  const actions = <>
    {error && <Feedback tone="error">{error}</Feedback>}
    {busy ? <Button busy>Starting attempt…</Button> : pointer ? <>
      {'attemptId' in pointer
        ? <Link className="btn b1" to={apiAttemptLocation(skill, pointer.attemptId)} state={{ title, catalogueId: id }}>{compact ? 'Continue' : 'Open saved attempt'}</Link>
        : <Feedback tone="warning">The previous start has no confirmed attempt ID. History lists submitted attempts only.</Feedback>}
      <Button variant="outline" onClick={() => { remember(null); setError(undefined); }}>Choose a new attempt</Button>
      <small>Starting again replaces an unfinished attempt on the same activity.</small>
    </> : <>
      {test && <label>Time limit <select className="inp" value={minutes} onChange={event => setMinutes(Number(event.target.value))}>
        {limits.map(value => <option key={value} value={value}>{value} minutes</option>)}
      </select></label>}
      <Button size={compact ? 'sm' : undefined} disabled={!valid} onClick={() => void start()}>{compact ? 'Start' : `Start ${test ? 'full test' : 'section'}`}</Button>
      {!valid && <Feedback tone="info">This activity has no valid questions or time limit.</Feedback>}
    </>}
  </>;
  return compact ? actions : <div className="workspace-actions" id="start-practice">{actions}</div>;
}
