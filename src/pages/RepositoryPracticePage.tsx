import {LoadingIndicator} from '../components/ui/LoadingIndicator';
import {CompactSelect} from '../components/ui/CompactSelect';
import {storeAnswer} from '../services/adapters/practiceAdapter';
import {resolveActivity} from '../services/domain/partPractice';
import {failure} from '../services/domain/contracts';
import {ResultLayout} from '../components/exam/ResultLayout';
import {estimatedListeningBand,type ObjectiveSkill} from '../services/domain/objectivePractice';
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
import { Heading } from './WorkspaceViews';
import { ReadingSplitPane } from './ReadingSplitPane';
import { ReadingLibraryLayout } from '../components/public/ReadingLibraryLayout';
import {ReadingReviewPanel} from './ReadingReviewPanel';
import {Modal} from '../components/ui/Modal';
import {formatElapsed} from '../components/exam/ExamRoomFrame';
import { activityId, estimatedAcademicBand } from '../services/domain/partPractice';

const catalog = (r: WorkspaceReads) => r.attempts.catalog();

export function RepositoryPracticePage({skill='Reading'}:{skill?:ObjectiveSkill}={}) {
  const [params, setParams] = useSearchParams();
  const attemptId = params.get('attempt');
  return attemptId ? <Session key={attemptId} id={attemptId} close={() => setParams({})} open={next=>setParams({attempt:next})}/> :
    <ReadingCatalog key={`${skill}:${params.get('set')??''}:${params.get('questionType')??''}:${params.get('part')??''}`} skill={skill} initialQuestionType={params.get('questionType')??''} initialPart={params.get('part')??''} selected={params.get('set')} clearSelection={()=>setParams({})} open={id => setParams({ attempt: id })}/>;
}

export function ReadingCatalog({ open, selected, clearSelection, skill='Reading',initialQuestionType='',initialPart='' }: { initialQuestionType?:string;initialPart?:string;skill?:ObjectiveSkill; open: (id: string) => void; selected: string | null; clearSelection: () => void }) {
  const q = useRepositoryQuery(catalog); const access = useRepositoryAccess();
  type Intent = { setId: string; base: Revisioned<PracticeCatalogView>; timeLimitMinutes?:number };
  const start = useRepositoryMutation<Intent, OwnedAttempt>((intent, operationId) =>
    access.repositories.attempts.start(intent.setId, { expectedRevision: intent.base.revision, operationId, ...(access.apiTransport && intent.timeLimitMinutes !== undefined ? { timeLimitMinutes: intent.timeLimitMinutes } : {}) }).then(result=>{
      const target=resolveActivity(intent.setId);if(!result.ok)return result;
      if(!target||result.value.value.questionSetId!==target.testId||result.value.value.partId!==target.partId)return failure('invalid-state','The selected activity did not match the saved attempt. No full test was opened. Reload saved activities.');return result;
    }),
    commit => open(commit.value.id));
  const raw=q.state.status==='ready'?q.state.value:null;
  const base=raw?{...raw,data:{sets:raw.data.sets.filter(s=>(s.skill??'Reading')===skill),attempts:raw.data.attempts.filter(a=>(a.skill??'Reading')===skill)}}:null;
  const [historySet,setHistorySet]=useState<string|null>(null);const [timed,setTimed]=useState<{id:string;title:string}|null>(null);const [minutes,setMinutes]=useState(skill==='Reading'?60:40);
  const isContinuing = (id: string) => !!base?.data.attempts.some(a=>a.questionSetId===id&&a.status==='in_progress');
  return <>
    {start.pending && <p role="status">Opening your practice activity…</p>}
    {start.error && <Card><p role="alert">{start.error.message}</p>
      <Button variant="outline" onClick={() => { start.clear(); void q.refresh(); }}>Reload saved activities</Button></Card>}
    {q.state.status === 'loading' ? <LoadingIndicator label="Loading practice activities…"/> : q.state.status === 'error' ?
      <Card><p role="alert">{q.state.error.message}</p><Button variant="outline" onClick={() => { void q.refresh(); }}>Try again</Button></Card> : base &&
      <ReadingLibraryLayout skill={skill} initialQuestionType={initialQuestionType} initialPart={initialPart} key={selected===null?'all':`selected:${selected}`} items={base.data.sets.filter(set=>selected===null||set.id===selected)} selected={selected!==null} onShowAll={clearSelection} continuing={set=>isContinuing(set.id)} action={set=>{
        const attempts=base.data.attempts.filter(a=>a.questionSetId===set.id);
        const pending=attempts.filter(a=>a.status==='in_progress');
        const completed=attempts.filter(a=>a.status==='completed');
        return <><Button size="sm" disabled={start.pending || start.intent !== null || pending.length>1} title={resolveActivity(set.id)?.partId?set.title:undefined} onClick={()=>{if(access.apiTransport&&!resolveActivity(set.id)?.partId&&!isContinuing(set.id)){setMinutes(skill==='Reading'?60:40);setTimed({id:set.id,title:set.title});}else void start.run({setId:set.id,base});}}>{isContinuing(set.id)?'Continue':'Start'}</Button>
          {(completed.length>0||pending.length>1)&&<Button size="sm" variant="outline" onClick={()=>setHistorySet(set.id)}>History ({completed.length+pending.length})</Button>}</>;
      }}/>}
    
    <Modal open={!!timed} title="Practice time" size="sm" onClose={()=>setTimed(null)} footer={<><Button variant="outline" onClick={()=>setTimed(null)}>Cancel</Button><Button disabled={start.pending||!base} onClick={()=>{if(timed&&base){setTimed(null);void start.run({setId:timed.id,base,timeLimitMinutes:minutes});}}}>Start practice</Button></>}><p>{timed?.title}</p><label>Time limit<CompactSelect className="inp" value={minutes} onChange={e=>setMinutes(Number(e.target.value))}>{Array.from({length:5},(_,i)=>(skill==='Reading'?50:30)+5*i).map(v=><option key={v} value={v}>{v} minutes</option>)}</CompactSelect></label><p>The attempt will be submitted when the backend deadline is reached.</p></Modal>
    <Modal open={historySet!==null} title="Saved attempts and results" onClose={()=>setHistorySet(null)} size="sm"><div className="bu-card-history-modal">{base?.data.attempts.filter(a=>a.questionSetId===historySet).map((a,i)=><Button key={a.id} variant="outline" onClick={()=>{setHistorySet(null);open(a.id);}}>{a.status==='completed'?`View result ${i+1}${a.score===undefined?'':` · ${a.score}`}`:`Continue attempt ${i+1}`}</Button>)}</div></Modal>
  </>;
}

type Draft = { base: Revisioned<PracticeSessionView>; answers: Map<string, ExamAnswer> };
type Intent = { kind: 'save'; draft: Draft } | { kind: 'submit'; base: Revisioned<PracticeSessionView>; answers?:ExamAnswer[] };
function Session({ id, close, open }: { id: string; close: () => void; open:(id:string)=>void }) {
  const select = useCallback((r: WorkspaceReads) => r.attempts.session(id), [id]);
  const q = useRepositoryQuery(select); const access = useRepositoryAccess();
  const [draft, setDraft] = useState<Draft | null>(null); const [confirm, setConfirm] = useState<Revisioned<PracticeSessionView> | null>(null);
  const pendingDraft = useRef(false);
  const [exitConfirm,setExitConfirm]=useState(false);
  const [detailMode,setDetailMode]=useState(false);const autoSubmitted=useRef(false);
  const retake = useRepositoryMutation<{setId:string;revision:number},OwnedAttempt>((intent,operationId)=>access.repositories.attempts.start(intent.setId,{expectedRevision:intent.revision,operationId}).then(result=>{const target=resolveActivity(intent.setId);if(!result.ok)return result;if(!target||result.value.value.questionSetId!==target.testId||result.value.value.partId!==target.partId)return failure('invalid-state','The saved attempt does not match the selected activity.');return result;}),commit=>open(commit.value.id));
  const cancelConfirm=useCallback(()=>{setConfirm(null);setExitConfirm(false);},[]);
  const mutation = useRepositoryMutation<Intent, OwnedAttempt>((intent, operationId) => {
    const base = intent.kind === 'save' ? intent.draft.base : intent.base;
    const write = { expectedRevision: base.revision, operationId };
    return intent.kind === 'save' ? access.repositories.attempts.saveAnswers(id, [...intent.draft.answers.values()], write)
      : access.repositories.attempts.submit(id, write, intent.answers);
  }, (commit, intent) => {
    const base = intent.kind === 'save' ? intent.draft.base : intent.base;
    q.acceptCommit({ revision: commit.revision, data: { ...base.data, attempt: commit.value,
      sections: commit.value.status === 'completed' ? [] : base.data.sections } });
    pendingDraft.current=false;setDraft(null);setExitConfirm(false);
    setConfirm(null);if(intent.kind==='save'){close();return;}
    if (commit.value.status === 'completed') void q.refresh();
  });
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (pendingDraft.current) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', warn); return () => window.removeEventListener('beforeunload', warn);
  }, []);
  const leave = () => { if (!pendingDraft.current && !mutation.pending) close(); };
  const reload = () => {
    if (mutation.pending) return;
    autoSubmitted.current=false;
    pendingDraft.current = false; setDraft(null); setConfirm(null); setExitConfirm(false); mutation.clear(); void q.refresh();
  };
  const ready = q.state.status === 'ready' ? q.state.value : null;
  // Retain the original read while a write/refresh is in flight. A later read
  // does not rebase edits. A newly finalized result always takes precedence.
  const observed = ready?.data.attempt.status === 'completed' ? ready : draft?.base ?? ready;
  const deadline=access.apiTransport&&observed?.data.attempt.status==='in_progress'?observed.data.deadlineAt:undefined;
  useEffect(()=>{if(deadline===undefined||!ready||ready.data.attempt.status!=='in_progress'||mutation.pending||mutation.intent!==null)return;const auto=()=>{if(Date.now()<deadline||autoSubmitted.current)return;autoSubmitted.current=true;setConfirm(null);setExitConfirm(false);void mutation.run({kind:'submit',base:ready,...(draft?{answers:[...draft.answers.values()]}:{})});};auto();const timer=window.setInterval(auto,250);return()=>window.clearInterval(timer);},[deadline,ready,draft,mutation.pending,mutation.intent]);
  const conflict = !!draft && !!ready && draft.base.revision !== ready.revision;
  const busy = mutation.pending || mutation.intent !== null || confirm !== null || conflict || q.state.status !== 'ready';
  function edit(questionId: string, value: string) {
    if (!ready || busy || (deadline!==undefined&&Date.now()>=deadline) || ready.data.attempt.status !== 'in_progress') return;
    pendingDraft.current = true; mutation.clear();
    if(access.apiTransport)storeAnswer(ready.data.attempt.userId,id,{questionId,value,updatedAt:Date.now()});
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
    {q.state.status === 'loading' && <LoadingIndicator label="Loading attempt…"/>}<Button variant="outline" onClick={leave}>Back to practice</Button></>;
  // On an authorization/read failure, do not keep displaying the previous
  // private question/answer projection. The draft stays in memory for retry.
  if (q.state.status === 'error') return <><Heading name="Attempt unavailable" text="Your saved activity could not be verified."/>{feedback}
    <Button variant="outline" disabled={mutation.pending} onClick={reload}>Discard unsaved changes and reload</Button></>;
  const data = observed.data;
  if (data.attempt.status === 'completed') {
    const result=data.attempt.result;
    if(detailMode&&data.review)return <ReadingReviewPanel noteToken={data.attempt.id} skill={data.attempt.skill==='Listening'?'Listening':'Reading'} review={data.review} detailMode onDetailed={()=>setDetailMode(true)} onSummary={()=>setDetailMode(false)}/>;
    const total=result.correct!==undefined&&result.incorrect!==undefined&&result.unanswered!==undefined?result.correct+result.incorrect+result.unanswered:undefined;
    const seconds=data.attempt.submittedAt===undefined?undefined:Math.max(0,Math.floor((data.attempt.submittedAt-data.attempt.startedAt)/1000));
    return <ResultLayout><div className="bu-reading-result"><h1 className="bu-r-title">Practice result: {data.title} <span className="bu-r-skill">{data.attempt.skill}</span></h1>
      <div className="bu-r-summary" aria-label="Saved result statistics"><div className="bu-r-overview"><div><span>Score</span><strong>{result.score??'—'}{(data.maxScore??total)!==undefined?`/${data.maxScore??total}`:''}</strong></div><div><span>Accuracy</span><strong>{total&&result.correct!==undefined?`${(result.correct/total*100).toFixed(1)}%`:'—'}</strong></div><div><span>Elapsed time</span><strong>{seconds===undefined?'—':formatElapsed(seconds)}</strong></div>{!data.attempt.partId&&(access.apiTransport?typeof result.band==='number':total===40&&typeof result.correct==='number')&&<div><span>Estimated band</span><strong>{(result.band??(access.apiTransport||typeof result.correct!=='number'?undefined:data.attempt.skill==='Listening'?estimatedListeningBand(result.correct):estimatedAcademicBand(result.correct)))?.toFixed(1)??'—'}</strong></div>}</div>
      {([{status:'correct',label:'Correct',value:result.correct,symbol:'✓'},{status:'incorrect',label:'Incorrect',value:result.incorrect,symbol:'×'},{status:'unanswered',label:'Unanswered',value:result.unanswered,symbol:'–'}] as const).map(m=><section className="bu-r-stat-card" key={m.status} data-status={m.status} aria-label={`${m.label}: ${m.value??'—'}`}><span className="bu-r-sign" aria-hidden="true">{m.symbol}</span><span>{m.label}</span><strong>{m.value??'—'}</strong><small>questions</small></section>)}</div>
      {draft&&<p>Unsaved edits were not applied to this completed attempt.</p>}{feedback}
      {retake.pending&&<p role="status">Opening practice…</p>}{retake.error&&<div role="alert"><p>{retake.error.message}</p><Button variant="outline" onClick={()=>{retake.clear();void q.refresh();}}>Refresh and try again</Button></div>}
      {data.gradeHistory?.length?<details className="bu-grade-history"><summary>Grade history ({data.gradeHistory.length} previous grades)</summary>{data.gradeHistory.map((g,i)=><p key={i}>{new Date(g.at).toLocaleString()} · Previous score: {g.score??'—'} · {g.reason}</p>)}</details>:null}
      {data.review?<ReadingReviewPanel skill={data.attempt.skill==='Listening'?'Listening':'Reading'} review={data.review} detailMode={false} onDetailed={()=>setDetailMode(true)} onSummary={()=>setDetailMode(false)}/>:<p className="bu-review-note" role="status">Detailed review is unavailable for this saved result. Your original score is preserved.</p>}      <div className="bu-r-actions">{data.review&&<Button onClick={()=>setDetailMode(true)}>View detailed answers</Button>}<Button variant="outline" onClick={()=>{pendingDraft.current=false;close();}}>Back to practice</Button><Link className="btn b4" to="/workspace/student/history">Learning History</Link><Button variant="outline" disabled={!ready||retake.pending||retake.intent!==null} onClick={()=>{if(ready)void retake.run({setId:activityId(data.attempt.questionSetId,data.attempt.partId),revision:ready.revision});}}>Try again</Button></div>
</div></ResultLayout>;
  }
  if(data.attempt.partId&&(data.sections.length!==1||data.sections[0].id!==data.attempt.partId))return <div role="alert"><p>This saved Part does not match its original section. It cannot be submitted as a full test.</p><Button variant="outline" onClick={leave}>Back to practice</Button></div>;
  const values = new Map(data.attempt.answers.map(a => [a.questionId, typeof a.value === 'string' ? a.value : '']));
  for (const a of draft?.answers.values() ?? []) if (typeof a.value === 'string') values.set(a.questionId, a.value);
  const questions = data.sections.flatMap(s => s.groups.flatMap(g => g.questions));
  const unanswered = questions.filter(qn => !values.get(qn.id)?.trim()).length;
  const submitDisabled=mutation.pending || mutation.intent !== null || confirm !== null || conflict || !ready || q.state.status !== 'ready';
  const requestSubmit=()=>{if(!submitDisabled&&ready){setExitConfirm(false);setConfirm(ready);}};
  return <div className="bu-reading-session">
    <ReadingSplitPane noteToken={data.attempt.id} skill={data.attempt.skill==='Listening'?'Listening':'Reading'} title={data.title} sections={data.sections} values={values} disabled={busy} onChange={edit} submissionDisabled={submitDisabled} onSubmitRequest={requestSubmit} startedAt={data.attempt.startedAt} deadlineAt={deadline} onCancelConfirmation={cancelConfirm} confirmationTitle={exitConfirm?'Leave practice?':'Submit your practice?'}
      feedback={<>{draft && <p role="status">{access.apiTransport?'Answers are stored on this device until submission.':'Unsaved changes · Answers will be saved when you confirm submission or leave.'}</p>}{q.state.status === 'loading' && <p role="status">Refreshing saved answers…</p>}{feedback}</>}
      actions={<div className="workspace-actions" style={{ flexWrap: 'wrap' }}>
      <Button disabled={submitDisabled} onClick={requestSubmit}>Submit practice</Button>
      <Button variant="outline" disabled={submitDisabled} onClick={()=>{if(ready){setExitConfirm(true);setConfirm(ready);}}}>Back to practice</Button>
    </div>}
    confirmation={confirm && ready ? exitConfirm?<><p>{access.apiTransport?'Answers are retained on this device only. The server clock continues.':'Your attempt will stay in progress. Any new answers will be saved before leaving.'}</p>{confirm.revision!==ready.revision&&<p role="alert">Saved data changed. Reload before leaving.</p>}<div className="workspace-actions"><Button disabled={mutation.pending||mutation.intent!==null||confirm.revision!==ready.revision} onClick={()=>{setConfirm(null);setExitConfirm(false);if(draft)void mutation.run({kind:'save',draft});else leave();}}>Confirm and leave</Button><Button variant="outline" onClick={cancelConfirm}>Keep practising</Button></div></>:<><p>{unanswered} unanswered question{unanswered === 1 ? '' : 's'}. You cannot edit this attempt after submission.</p>
      {confirm.revision !== ready.revision && <p role="alert">Saved data changed. Cancel and review the latest answers before confirming.</p>}
      <div className="workspace-actions"><Button disabled={mutation.pending || mutation.intent !== null || confirm.revision !== ready.revision} onClick={() => { setConfirm(null); void mutation.run({ kind: 'submit', base: confirm, ...(draft?{answers:[...draft.answers.values()]}:{}) }); }}>Confirm submission</Button>
        <Button variant="outline" onClick={cancelConfirm}>Keep practising</Button></div></> : null}/>
  </div>;
}
