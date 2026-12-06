import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { useRepositoryAccess } from '../contexts/RepositoryIntegrationContext';
import { useRepositoryMutation } from '../hooks/useRepositoryMutation';
import { useRepositoryQuery } from '../hooks/useRepositoryQuery';
import type { OwnedAttempt, PracticeCatalogView, PracticeSessionView } from '../services/domain/contracts';
import type { ExamAnswer } from '../types/exam';
import type { Revisioned, WorkspaceReads } from '../services/repositories/revisionAccess';
import { Empty, Heading } from './WorkspaceViews';
import { ReadingSplitPane } from './ReadingSplitPane';

const catalog = (r: WorkspaceReads) => r.attempts.catalog();
const practiceLink = (id: string) => '?attempt=' + encodeURIComponent(id);

export function RepositoryPracticePage() {
  const [params, setParams] = useSearchParams();
  const attemptId = params.get('attempt');
  return attemptId ? <Session key={attemptId} id={attemptId} close={() => setParams({})}/> :
    <Catalog open={id => setParams({ attempt: id })}/>;
}

function Catalog({ open }: { open: (id: string) => void }) {
  const q = useRepositoryQuery(catalog); const access = useRepositoryAccess();
  const [search, setSearch] = useState('');
  type Intent = { setId: string; base: Revisioned<PracticeCatalogView> };
  const start = useRepositoryMutation<Intent, OwnedAttempt>((intent, operationId) =>
    access.repositories.attempts.start(intent.setId, { expectedRevision: intent.base.revision, operationId }),
    commit => open(commit.value.id));
  return <><Heading name="Reading practice" text="Choose an untimed reading activity or return to a saved attempt."/>
    <p>Timed mock exams and Listening audio activities are not available in this practice flow.</p>
    {start.pending && <p role="status">Opening your practice activity…</p>}
    {start.error && <Card><p role="alert">{start.error.message}</p>
      <Button variant="outline" onClick={() => { start.clear(); void q.refresh(); }}>Reload saved activities</Button></Card>}
    {q.state.status === 'loading' ? <p role="status">Loading practice activities…</p> : q.state.status === 'error' ?
      <Card><p role="alert">{q.state.error.message}</p><Button variant="outline" onClick={() => { void q.refresh(); }}>Try again</Button></Card> : <>
        <label>Find a reading activity<input className="inp" type="search" value={search} onChange={e => setSearch(e.target.value)}/></label>
        <section className="workspace-card-list">{q.state.value.data.sets.filter(set => set.title.toLowerCase().includes(search.trim().toLowerCase())).map(set =>
          <Card key={set.id}><span className="status-badge">Reading</span><h2>{set.title}</h2><p>{set.questionCount} questions · Untimed</p>
            <Button disabled={start.pending || start.intent !== null} onClick={() => {
              if (q.state.status === 'ready') void start.run({ setId: set.id, base: q.state.value });
            }}>Start or resume</Button></Card>)}</section>
        {!q.state.value.data.sets.some(set => set.title.toLowerCase().includes(search.trim().toLowerCase())) && <Empty>No matching reading activities. Try a different search.</Empty>}
        <h2>Your attempts</h2>
        {q.state.value.data.attempts.length ? <section className="workspace-card-list">{q.state.value.data.attempts.map(a =>
          <Card key={a.id}><h3>{a.title}</h3><p>{a.status === 'completed' ? 'Completed' : 'In progress'}{a.score !== undefined ? ' · Score: ' + a.score : ''}</p>
            <Link className="btn b4" to={practiceLink(a.id)}>{a.status === 'completed' ? 'View result' : 'Resume practice'}</Link></Card>)}</section> : <Empty>No saved attempts yet.</Empty>}
      </>}
  </>;
}

type Draft = { base: Revisioned<PracticeSessionView>; answers: Map<string, ExamAnswer> };
type Intent = { kind: 'save'; draft: Draft } | { kind: 'submit'; base: Revisioned<PracticeSessionView> };
function Session({ id, close }: { id: string; close: () => void }) {
  const select = useCallback((r: WorkspaceReads) => r.attempts.session(id), [id]);
  const q = useRepositoryQuery(select); const access = useRepositoryAccess();
  const [draft, setDraft] = useState<Draft | null>(null); const [confirm, setConfirm] = useState<Revisioned<PracticeSessionView> | null>(null);
  const pendingDraft = useRef(false);
  const confirmation = useRef<HTMLDivElement>(null);
  useEffect(() => { if (confirm) confirmation.current?.scrollIntoView?.({ block: 'nearest' }); }, [confirm]);
  const mutation = useRepositoryMutation<Intent, OwnedAttempt>((intent, operationId) => {
    const base = intent.kind === 'save' ? intent.draft.base : intent.base;
    const write = { expectedRevision: base.revision, operationId };
    return intent.kind === 'save' ? access.repositories.attempts.saveAnswers(id, [...intent.draft.answers.values()], write)
      : access.repositories.attempts.submit(id, write);
  }, (commit, intent) => {
    const base = intent.kind === 'save' ? intent.draft.base : intent.base;
    q.acceptCommit({ revision: commit.revision, data: { ...base.data, attempt: commit.value,
      sections: commit.value.status === 'completed' ? [] : base.data.sections } });
    if (intent.kind === 'save') { pendingDraft.current = false; setDraft(null); }
    setConfirm(null);
  });
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (pendingDraft.current) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', warn); return () => window.removeEventListener('beforeunload', warn);
  }, []);
  const leave = () => { if (!pendingDraft.current && !mutation.pending) close(); };
  const reload = () => {
    if (mutation.pending) return;
    pendingDraft.current = false; setDraft(null); setConfirm(null); mutation.clear(); void q.refresh();
  };
  const ready = q.state.status === 'ready' ? q.state.value : null;
  // Retain the original read while a write/refresh is in flight. A later read
  // does not rebase edits. A newly finalized result always takes precedence.
  const observed = ready?.data.attempt.status === 'completed' ? ready : draft?.base ?? ready;
  const conflict = !!draft && !!ready && draft.base.revision !== ready.revision;
  const busy = mutation.pending || mutation.intent !== null || confirm !== null || conflict || q.state.status !== 'ready';
  function edit(questionId: string, value: string) {
    if (!ready || busy || ready.data.attempt.status !== 'in_progress') return;
    pendingDraft.current = true; mutation.clear();
    setDraft(old => {
      const base = old?.base ?? ready;
      const answers = new Map(old?.answers);
      const previous = answers.get(questionId) ?? base.data.attempt.answers.find(a => a.questionId === questionId);
      answers.set(questionId, { questionId, value, updatedAt: Math.max(Date.now(), previous?.updatedAt ?? 0) });
      return { base, answers };
    });
  }
  const feedback = <>{mutation.pending && <p role="status">Saving your practice activity…</p>}
    {mutation.saved && <p role="status">Your changes have been saved.</p>}
    {mutation.error && <Card><p role="alert">{mutation.error.message}</p>
      {mutation.error.retryable && mutation.error.code !== 'conflict' && mutation.intent && !conflict &&
        <Button disabled={mutation.pending} variant="outline" onClick={() => { if (mutation.intent) void mutation.run(mutation.intent); }}>Retry</Button>}
      <Button variant="outline" disabled={mutation.pending} onClick={reload}>Reload saved attempt (discard unsaved changes)</Button></Card>}
    {conflict && !mutation.error && !mutation.pending && <Card><p role="alert">This attempt has changed. Your unsaved answers are not applied to the newer revision.</p>
      <Button variant="outline" onClick={reload}>Reload saved attempt (discard unsaved changes)</Button></Card>}
    {q.state.status === 'error' && <Card><p role="alert">{q.state.error.message}</p><Button variant="outline" onClick={() => { void q.refresh(); }}>Try again</Button></Card>}</>;
  if (!observed) return <><Heading name="Reading practice" text="Open your saved attempt."/>{feedback}
    {q.state.status === 'loading' && <p role="status">Loading attempt…</p>}<Button variant="outline" onClick={leave}>Back to practice</Button></>;
  // On an authorization/read failure, do not keep displaying the previous
  // private question/answer projection. The draft stays in memory for retry.
  if (q.state.status === 'error') return <><Heading name="Attempt unavailable" text="Your saved activity could not be verified."/>{feedback}
    <Button variant="outline" disabled={mutation.pending} onClick={reload}>Discard unsaved changes and reload</Button></>;
  const data = observed.data;
  if (data.attempt.status === 'completed') {
    const result = data.attempt.result;
    return <><Heading name="Practice result" text={data.title}/><Card><h2>{data.title}</h2>
      {result.score !== undefined && <p>Score: <strong>{result.score}</strong></p>}
      {result.correct !== undefined && <p>Correct: {result.correct}</p>}
      {result.incorrect !== undefined && <p>Incorrect: {result.incorrect}</p>}
      {result.unanswered !== undefined && <p>Unanswered: {result.unanswered}</p>}
      {result.band !== undefined && <p>Band: {result.band}</p>}
      <p>Completed. This is your saved result.</p>
      {draft && <p>Unsaved edits were not applied to this completed attempt.</p>}</Card>{feedback}
      <Button variant="outline" onClick={() => { pendingDraft.current = false; close(); }}>Back to practice</Button>
      <Link className="btn b4" to="/workspace/student/history">Learning History</Link></>;
  }
  const values = new Map(data.attempt.answers.map(a => [a.questionId, typeof a.value === 'string' ? a.value : '']));
  for (const a of draft?.answers.values() ?? []) if (typeof a.value === 'string') values.set(a.questionId, a.value);
  const questions = data.sections.flatMap(s => s.groups.flatMap(g => g.questions));
  const unanswered = questions.filter(qn => !values.get(qn.id)?.trim()).length;
  return <div className="bu-reading-session"><Heading instructions name={data.title} text="Untimed Reading practice. Save your answers before leaving or submitting."/>
    <Card className="workspace-summary"><p>{questions.length - unanswered} of {questions.length} answered · {unanswered} unanswered</p>
      {draft && <p role="status">Unsaved changes</p>}{q.state.status === 'loading' && <p role="status">Refreshing saved answers…</p>}</Card>
    {feedback}
    <ReadingSplitPane sections={data.sections} values={values} disabled={busy} onChange={edit}
      actions={<div className="workspace-actions" style={{ flexWrap: 'wrap' }}>
      <Button disabled={busy || !draft} onClick={() => { if (draft) void mutation.run({ kind: 'save', draft }); }}>Save answers</Button>
      <Button variant="outline" disabled={!!draft || mutation.pending || mutation.intent !== null || confirm !== null || !ready} onClick={() => { if (ready) setConfirm(ready); }}>Submit practice</Button>
      <Button variant="outline" disabled={!!draft || mutation.pending || confirm !== null} onClick={leave}>Back to practice</Button>
      {draft && !mutation.pending && <Button variant="outline" onClick={reload}>Discard unsaved changes</Button>}
    </div>}/>
    {confirm && ready && <div ref={confirmation} className="bu-reading-confirm"><Card><h2>Submit your practice?</h2><p>{unanswered} unanswered question{unanswered === 1 ? '' : 's'}. You cannot edit this attempt after submission.</p>
      {confirm.revision !== ready.revision && <p role="alert">Saved data changed. Cancel and review the latest answers before confirming.</p>}
      <div className="workspace-actions"><Button disabled={mutation.pending || mutation.intent !== null || confirm.revision !== ready.revision} onClick={() => { setConfirm(null); void mutation.run({ kind: 'submit', base: confirm }); }}>Confirm submission</Button>
        <Button variant="outline" onClick={() => setConfirm(null)}>Keep practising</Button></div></Card></div>}
  </div>;
}
