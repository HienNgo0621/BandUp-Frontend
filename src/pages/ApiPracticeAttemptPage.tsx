import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { Feedback } from '../components/ui/Feedback';
import { useRepositoryAccess } from '../contexts/RepositoryIntegrationContext';
import { useAuth } from '../hooks/useAuth';
import { useApiRead } from '../hooks/useApiRead';
import { failure, type DomainError } from '../services/domain/contracts';
import type { ObjectiveSkill } from '../services/domain/objectivePractice';
import { practiceAnswerEntries, practiceUuid, type ActiveAttempt, type PracticeAttemptRepository, type SubmittedAttempt } from '../services/domain/practiceAttempt';
import { readPracticeDraft, writePracticeDraft, type PracticeDraft } from '../services/storage/practiceAttemptDraft';
import { ReadingSplitPane } from './ReadingSplitPane';
import { ApiAttemptAnswer } from './ApiAttemptAnswer';
import { ApiPracticeResult } from './ApiPracticeResult';
import { annotationInputs } from './practiceAttemptAnnotations';
import { studentPracticePath } from './practiceAttemptRoutes';

export function ApiPracticeAttemptPage({ id, skill }: { id: string; skill: ObjectiveSkill }) {
  const { practiceAttempts } = useRepositoryAccess();
  const { user } = useAuth();
  const location = useLocation();
  const { title, catalogueId } = (location.state as { title?: unknown; catalogueId?: unknown } | null) ?? {};
  if (!practiceAttempts || user?.role !== 'student') return <Feedback tone="error">Practice attempts require a Student account.</Feedback>;
  return <AttemptRoute key={`${skill}:${id}`} id={id} skill={skill} userId={user.id} repository={practiceAttempts}
    title={typeof title === 'string' ? title : undefined} catalogueId={typeof catalogueId==='string'&&practiceUuid.test(catalogueId)?catalogueId:undefined}/>;
}

function AttemptRoute({ id, skill, userId, repository, title, catalogueId }: {
  id: string; skill: ObjectiveSkill; userId: string; repository: PracticeAttemptRepository; title?: string; catalogueId?: string;
}) {
  const [submitted, setSubmitted] = useState<SubmittedAttempt>();
  const load = useCallback(async (signal: AbortSignal) => {
    const result = await repository.get(id, signal);
    return result.ok && result.value.skill !== skill ? failure('not-found', 'This attempt does not belong to this skill.') : result;
  }, [id, repository, skill]);
  const { result, retry } = useApiRead(load);
  const commit = (attempt: SubmittedAttempt) => {
    writePracticeDraft(userId, attempt.id, null);
    setSubmitted(attempt);
  };
  const completed = submitted ?? (result?.ok && result.value.status === 'SUBMITTED' ? result.value : undefined);
  useEffect(() => { if (completed) writePracticeDraft(userId, completed.id, null); }, [completed, userId]);
  if (completed) return <ApiPracticeResult attempt={completed} repository={repository} title={title} catalogueId={catalogueId}/>;
  if (!result) return <Feedback tone="info">Loading practice attempt…</Feedback>;
  if (!result.ok) return <div className="public-container reading-library-page">
    <Feedback tone="error">{result.error.message}</Feedback>
    {result.error.code !== 'not-found' && <Button variant="outline" onClick={retry}>Try again</Button>}
    <Link className="btn b4" to={studentPracticePath(skill)}>Back to practice</Link>
  </div>;
  if (result.value.status !== 'IN_PROGRESS') return null;
  return <ActiveRoom attempt={result.value} repository={repository} userId={userId} title={title} complete={commit}/>;
}

function remainingSeconds(deadline: number | null) {
  return deadline === null ? undefined : Math.max(0, Math.ceil((deadline-Date.now())/1000));
}

function uncertain(error: DomainError) {
  return error.status === 409
    || ['server-error','network-failed','request-timeout','request-cancelled','invalid-response','invalid-state','unauthenticated'].includes(error.code);
}

function ActiveRoom({ attempt, repository, userId, title, complete }: {
  attempt: ActiveAttempt; repository: PracticeAttemptRepository; userId: string; title?: string; complete: (attempt: SubmittedAttempt) => void;
}) {
  const [draft, setDraft] = useState(() => readPracticeDraft(userId, attempt.id));
  const [stored, setStored] = useState(true);
  const [seconds, setSeconds] = useState(()=>remainingSeconds(attempt.deadlineAt));
  const [busy, setBusy] = useState<'submit'|'check'|null>(null);
  const [needsCheck, setNeedsCheck] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string>();
  const active = useRef(false);
  const operation = useRef(false);
  const checking = useRef<AbortController>();
  const values = new Map(draft.answers);
  const groups = new Map(attempt.sections.flatMap(section=>section.groups.flatMap(group=>group.questions.map(question=>[question.id, { group, question }] as const))));
  const expiry = seconds === 0;
  useEffect(() => { active.current = true; return () => { active.current = false; checking.current?.abort(); }; }, []);
  useEffect(() => {
    if (attempt.deadlineAt === null) return;
    const update = () => setSeconds(remainingSeconds(attempt.deadlineAt));
    update();
    const timer = window.setInterval(update, 250);
    return () => window.clearInterval(timer);
  }, [attempt.deadlineAt]);

  function save(next: PracticeDraft) {
    setDraft(next);
    setStored(writePracticeDraft(userId, attempt.id, next));
  }
  function edit(id: string, value: string) {
    if (operation.current || remainingSeconds(attempt.deadlineAt) === 0) return;
    const next = new Map(draft.answers);
    if (value) next.set(id, value);
    else next.delete(id);
    save({ ...draft, answers: [...next] });
  }
  async function reconcile() {
    setBusy('check');
    const controller = new AbortController();
    checking.current = controller;
    const status = await repository.get(attempt.id, controller.signal);
    if (!active.current || controller.signal.aborted) return;
    if (!status.ok) {
      setNeedsCheck(true);
      setError(`Submission status could not be verified. ${status.error.message}`);
    } else if (status.value.skill !== attempt.skill || status.value.mode !== attempt.mode) {
      setNeedsCheck(true);
      setError('The server response did not match this attempt.');
    } else if (status.value.status === 'SUBMITTED') complete(status.value);
    else {
      setNeedsCheck(false);
      setError('The server reports this attempt is still in progress. You can submit it again.');
    }
  }
  async function check() {
    if (operation.current) return;
    operation.current = true;
    try { await reconcile(); }
    finally { operation.current = false; if (active.current) setBusy(null); }
  }
  async function submit() {
    if (operation.current || needsCheck) return;
    operation.current = true;
    setConfirm(false);
    setBusy('submit');
    setError(undefined);
    save({ ...draft, submissionChecked: true });
    try {
      const result = await repository.submit(attempt, practiceAnswerEntries(attempt, values), annotationInputs(draft.marks, attempt.sections));
      if (!active.current) return;
      if (result.ok) complete(result.value);
      else if (uncertain(result.error)) {
        setError(result.error.message);
        setNeedsCheck(true);
        await reconcile();
      } else setError(result.error.message);
    } finally { operation.current = false; if (active.current) setBusy(null); }
  }
  useEffect(() => {
    if (expiry && !draft.submissionChecked && !busy && !needsCheck) void submit();
  });
  const locked = busy !== null || expiry || needsCheck;
  const feedback = <>
    {(!stored || draft.answers.length > 0 || draft.marks.length > 0) && <p role="status">
      {stored ? 'Answers are kept as a draft in this tab until submission.' : 'Browser storage is unavailable. Keep this page open to retain your draft.'}
    </p>}
    {expiry && <p>Time is up. Answers are locked.</p>}
    {busy && <p role="status">{busy === 'submit' ? 'Submitting practice…' : 'Checking submission status…'}</p>}
    {error && <Feedback tone="error">{error}</Feedback>}
    {needsCheck && <Button variant="outline" disabled={busy!==null} onClick={()=>void check()}>Check attempt status</Button>}
  </>;
  const submitDisabled = busy !== null || needsCheck;
  return <div className="bu-reading-session"><ReadingSplitPane skill={attempt.skill} sections={attempt.sections} values={values} disabled={locked} onChange={edit}
    title={title ?? (attempt.mode === 'TEST' ? 'Full test' : attempt.sections[0].title)} startedAt={attempt.startedAt} countdown={seconds}
    feedback={feedback} submissionDisabled={submitDisabled}
    renderAnswer={id=>{ const row = groups.get(id)!; return <ApiAttemptAnswer {...row} values={values} disabled={locked} set={edit}/>; }}
    annotations={{ items: draft.marks, disabled: locked, change: marks=>save({ ...draft, marks }), hint: 'Highlights and notes are sent with your answers. Add text to a note to include it.' }}
    actions={<div className="workspace-actions">
      <Button disabled={submitDisabled} onClick={()=>setConfirm(true)}>Submit practice</Button>
      <Link className="btn b4" to={studentPracticePath(attempt.skill)}>Back to practice</Link>
    </div>}
    confirmation={confirm ? <>
      <p>{groups.size-practiceAnswerEntries(attempt, values).length} unanswered. You cannot edit answers after submission.</p>
      <Button disabled={submitDisabled} onClick={()=>void submit()}>Confirm submission</Button>
      <Button variant="outline" onClick={()=>setConfirm(false)}>Back</Button>
    </> : null} onCancelConfirmation={()=>setConfirm(false)}
  /></div>;
}
