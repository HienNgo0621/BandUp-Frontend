import { useCallback } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { DataTable, PageHeader } from '../components/ui/DesignSystem';
import { Feedback } from '../components/ui/Feedback';
import { formatElapsed } from '../components/exam/ExamRoomFrame';
import { useOptionalRepositoryAccess } from '../contexts/RepositoryIntegrationContext';
import { useApiRead } from '../hooks/useApiRead';
import type { PracticeAttemptRepository } from '../services/domain/practiceAttempt';
import { apiAttemptLocation } from './practiceAttemptRoutes';

export function StudentHistoryRoute() {
  const access=useOptionalRepositoryAccess();
  return access?.practiceAttempts ? <ApiPracticeHistory repository={access.practiceAttempts}/> : <Navigate to="/workspace/student#practice-history" replace/>;
}

function ApiPracticeHistory({ repository }: { repository: PracticeAttemptRepository }) {
  const [params, setParams] = useSearchParams();
  const rawPage = Number(params.get('page'));
  const page = Number.isSafeInteger(rawPage)&&rawPage>=1 ? rawPage : 1;
  const rawSkill = params.get('skill'), rawMode = params.get('mode');
  const skill = rawSkill === 'Reading' || rawSkill === 'Listening' ? rawSkill : undefined;
  const mode = rawMode === 'TEST' || rawMode === 'SECTION' ? rawMode : undefined;
  const load = useCallback((signal: AbortSignal)=>repository.history({ page, skill, mode }, signal),[repository,page,skill,mode]);
  const { result, retry } = useApiRead(load);
  function change(key:string,value:string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key,value); else next.delete(key);
    next.delete('page');
    setParams(next);
  }
  const info = result?.ok ? result.value : undefined;
  const lastPage = info ? Math.max(1, Math.ceil(info.total/info.pageSize)) : 1;
  function go(index:number) {
    const next = new URLSearchParams(params);
    if (index === 1) next.delete('page'); else next.set('page',String(index));
    setParams(next);
  }
  return <>
    <PageHeader title="Learning History" description="Submitted Reading and Listening attempts"/>
    <div className="bu-history-filter">
      <label>Skill <select className="inp" value={skill??''} onChange={event=>change('skill',event.target.value)}><option value="">All skills</option><option>Reading</option><option>Listening</option></select></label>
      <label>Practice mode <select className="inp" value={mode??''} onChange={event=>change('mode',event.target.value)}><option value="">All practice modes</option><option value="TEST">Full test</option><option value="SECTION">Section</option></select></label>
    </div>
    {!result ? <Feedback tone="info">Loading practice history…</Feedback> : !result.ok ? <>
      <Feedback tone="error">{result.error.message}</Feedback><Button variant="outline" onClick={retry}>Try again</Button>
    </> : <>
      {!result.value.items.length ? <Feedback tone="info">No submitted attempts on this page.</Feedback> : <DataTable aria-label="Submitted practice attempts">
        <thead><tr><th scope="col">Activity</th><th scope="col">Score</th><th scope="col">Elapsed time</th><th scope="col">Submitted</th><th scope="col">Review</th></tr></thead>
        <tbody>{result.value.items.map(item=><tr key={item.id}>
          <td>{item.target.title}<br/><small>{item.skill} · {item.mode==='TEST'?'Full test':'Section'}{item.target.practiceTestTitle?` · ${item.target.practiceTestTitle}`:''}</small></td>
          <td>{item.score}/{item.maxScore}{item.band!==null&&` · Band ${item.band}`}</td><td>{formatElapsed(item.durationSeconds)}</td>
          <td><time dateTime={new Date(item.submittedAt).toISOString()}>{new Date(item.submittedAt).toLocaleString()}</time></td>
          <td><Link to={apiAttemptLocation(item.skill,item.id)} state={{ title: item.target.title }}>View result</Link></td>
        </tr>)}</tbody>
      </DataTable>}
      {(result.value.page>1||lastPage>1)&&<nav className="workspace-actions" aria-label="Practice history pagination">
        {result.value.page>1&&<Button variant="outline" onClick={()=>go(Math.min(lastPage,result.value.page-1))}>Previous page</Button>}
        <span>Page {result.value.page} of {lastPage}</span>
        {result.value.page<lastPage&&<Button variant="outline" onClick={()=>go(result.value.page+1)}>Next page</Button>}
      </nav>}
    </>}
  </>;
}
