import { useCallback, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { Feedback } from '../components/ui/Feedback';
import { formatElapsed } from '../components/exam/ExamRoomFrame';
import { useOptionalRepositoryAccess } from '../contexts/RepositoryIntegrationContext';
import { useApiRead } from '../hooks/useApiRead';
import { useAuth } from '../hooks/useAuth';
import type { AttemptHistoryItem, PracticeAttemptRepository } from '../services/domain/practiceAttempt';
import { DashboardActivity } from './DashboardActivity';
import { LearningHistoryGroup, LearningOverviewHeading } from './LearningOverview';
import { LearningTargetPanels } from './LearningTargetsCard';
import { Heading, Empty, workspaceDate } from './WorkspaceViews';
import { apiAttemptLocation } from './practiceAttemptRoutes';

export function StudentHistoryRoute() {
  const access=useOptionalRepositoryAccess();
  return access?.practiceAttempts ? <ApiPracticeHistory repository={access.practiceAttempts}/> : <Navigate to="/workspace/student#practice-history" replace/>;
}

export function ApiStudentHome({ repository }: { repository: PracticeAttemptRepository }) {
  const { user } = useAuth();
  const [analysis,setAnalysis] = useState<'tests'|'types'|'parts'>('tests');
  return <section className="bu-learning-overview ds-student-dashboard">
    <LearningOverviewHeading name={user?.name}/>
    <LearningTargetPanels unavailable/>
    <DashboardActivity/>
    <section id="practice-history" className="card bu-history-analytics">
      <header><h2>Practice history</h2></header>
      <div className="bu-analysis-tabs" role="group" aria-label="History analysis">
        <button type="button" aria-pressed={analysis==='tests'} onClick={()=>setAnalysis('tests')}>By test name</button>
        <button type="button" aria-pressed={analysis==='types'} onClick={()=>setAnalysis('types')}>By question type</button>
        <button type="button" aria-pressed={analysis==='parts'} onClick={()=>setAnalysis('parts')}>By passage or part</button>
      </div>
      {analysis==='tests' ? <ApiPracticeHistory repository={repository} embedded/>
        : <Feedback tone="info">Aggregate practice analysis is unavailable in API mode.</Feedback>}
    </section>
  </section>;
}

function ApiPracticeHistory({ repository, embedded = false }: { repository: PracticeAttemptRepository; embedded?: boolean }) {
  const [params, setParams] = useSearchParams();
  const [search,setSearch] = useState('');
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
  const groups = new Map<string, AttemptHistoryItem[]>();
  for (const item of info?.items ?? []) {
    if (!`${item.target.title} ${item.target.practiceTestTitle ?? ''}`.toLowerCase().includes(search.trim().toLowerCase())) continue;
    const rows = groups.get(item.target.id) ?? [];
    rows.push(item);
    groups.set(item.target.id, rows);
  }
  const content = <>
    {!embedded && <Heading name="Learning History" text="Review your submitted Reading and Listening attempts."/>}
    <div className="bu-history-filter">
      <label>Search tests<input type="search" className="inp" value={search} onChange={event=>setSearch(event.target.value)} placeholder="Search this page by test title"/></label>
      <div className="ds-history-tabs" role="group" aria-label="Filter practice history">
        {['All skills', 'Reading', 'Listening'].map(label => <button key={label} type="button" aria-pressed={(skill ?? 'All skills') === label} onClick={()=>change('skill',label==='All skills'?'':label)}>{label}</button>)}
        {['Writing','Speaking','Mock Test'].map(label=><button key={label} type="button" disabled title={`${label} history is unavailable in API mode`}>{label}</button>)}
      </div>
      <label>Practice mode <select className="inp" value={mode??''} onChange={event=>change('mode',event.target.value)}><option value="">All practice modes</option><option value="TEST">Full test</option><option value="SECTION">Section</option></select></label>
    </div>
    {!result ? <Feedback tone="info">Loading practice history…</Feedback> : !result.ok ? <>
      <Feedback tone="error">{result.error.message}</Feedback><Button variant="outline" onClick={retry}>Try again</Button>
    </> : <>
      {!groups.size ? <Empty>{search.trim()&&result.value.items.length?'No attempts on this page match your search.':'No submitted attempts on this page.'}</Empty> : [...groups].map(([id, rows])=>
        <LearningHistoryGroup key={id} title={rows[0].target.title} skill={rows[0].skill}>
          {rows.map(item=><tr key={item.id}>
            <td><div className="bu-cell-stack"><strong><time dateTime={new Date(item.submittedAt).toISOString()}>{workspaceDate(item.submittedAt)}</time></strong>
              <div className="bu-history-tags"><span>{item.mode==='TEST'?'Full test':'Section'}</span>{item.target.practiceTestTitle&&<span>{item.target.practiceTestTitle}</span>}</div>
            </div></td>
            <td>{item.score}/{item.maxScore}{item.band!==null&&` · Band ${item.band}`}</td>
            <td>{formatElapsed(item.durationSeconds)}</td>
            <td><div className="bu-analysis-actions">
              <Link className="bu-table-link" to={apiAttemptLocation(item.skill,item.id)} state={{ title: item.target.title, catalogueId: item.target.id }}>View result</Link>
              <Link className="bu-table-link" to={{pathname:`/workspace/student/practice/${item.skill.toLowerCase()}`,search:item.mode==='TEST'?`?view=tests&test=${item.target.id}`:`?section=${item.target.id}`}}>Practise again</Link>
            </div></td>
          </tr>)}
        </LearningHistoryGroup>)}
      {(result.value.page>1||lastPage>1)&&<nav className="workspace-actions" aria-label="Practice history pagination">
        {result.value.page>1&&<Button variant="outline" onClick={()=>go(Math.min(lastPage,result.value.page-1))}>Previous page</Button>}
        <span>Page {result.value.page} of {lastPage}</span>
        {result.value.page<lastPage&&<Button variant="outline" onClick={()=>go(result.value.page+1)}>Next page</Button>}
      </nav>}
    </>}
  </>;
  return embedded ? content : <section className="bu-learning-overview">{content}</section>;
}
