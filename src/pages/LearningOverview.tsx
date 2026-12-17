import {useState,useDeferredValue,useEffect,type ReactNode} from 'react';
import {Link,useLocation} from 'react-router-dom';
import {HistoryAnalytics} from './HistoryAnalytics';
import {useRepositoryQuery} from '../hooks/useRepositoryQuery';
import type {WorkspaceReads} from '../services/repositories/revisionAccess';
import {resolveActivity} from '../services/domain/partPractice';
import type {PracticeCatalogView} from '../services/domain/contracts';
import {Button} from '../components/ui/Button';
import {Heading} from './WorkspaceViews';
import {DashboardActivity} from './DashboardActivity';
import {LearningTargetsCard} from './LearningTargetsCard';
import {DataTable,StatusBadge} from '../components/ui/DesignSystem';
const catalog=(r:WorkspaceReads)=>r.attempts.catalog();
const history=(r:WorkspaceReads)=>r.learning.history();
type Attempt=PracticeCatalogView['attempts'][number];
const skills=['Reading','Listening','Writing','Speaking','Mock Test'];
const date=(n:number)=>new Intl.DateTimeFormat('en-GB',{day:'2-digit',month:'short',year:'numeric'}).format(n);
const elapsed=(n?:number)=>n===undefined?'—':[Math.floor(n/3600),Math.floor(n/60)%60,n%60].map(x=>String(Math.floor(x)).padStart(2,'0')).join(':');
const resultText=(a?:Attempt,raw?:number)=>a?.score!==undefined&&a.total!==undefined?`${a.score}/${a.total}`:raw!==undefined?`${raw} correct`:'—';
const url=(a:Attempt)=>`/workspace/student/practice/${(a.skill??'Reading').toLowerCase()}?attempt=${encodeURIComponent(a.id)}`;
export function LearningOverviewHeading({name}:{name?:string}) {
 return <Heading intro name={name?`Welcome back, ${name.split(' ')[0]}`:'Your learning'} text="Make progress, one practice at a time."/>;
}
export function StudentDashboardView({name,targets,activity,children}:{
  name?:string;targets:ReactNode;activity:ReactNode;children:ReactNode;
}) {
  return <section className="bu-learning-overview ds-student-dashboard">
    <LearningOverviewHeading name={name}/>{targets}{activity}{children}
  </section>;
}
export function LearningHistoryGroup({title,skill,children}:{title:string;skill:string;children:ReactNode}) {
 return <article className="card bu-history-group"><header><div><h2>{title}</h2><div className="bu-history-tags"><span>{skill}</span></div></div></header>
  <DataTable className="bu-history-table" aria-label={`Attempts for ${title}`}><colgroup><col style={{width:'42%'}}/><col style={{width:'17%'}}/><col style={{width:'21%'}}/><col style={{width:'20%'}}/></colgroup>
   <thead><tr><th scope="col">Date</th><th scope="col">Result</th><th scope="col">Time spent</th><th scope="col">Action</th></tr></thead><tbody>{children}</tbody>
  </DataTable>
 </article>;
}
export function LearningOverview({progress=false,name}:{progress?:boolean;name?:string;notesCount?:number;unreadCount?:number;planTasks?:{id:string|number;title:string;skill:string;minutes:number;done:boolean}[]}){
 const c=useRepositoryQuery(catalog),h=useRepositoryQuery(history);const [filter,setFilter]=useState('All skills'),[search,setSearch]=useState('');const deferredSearch=useDeferredValue(search);const {hash}=useLocation();const ready=c.state.status==='ready'&&h.state.status==='ready';useEffect(()=>{if(ready&&progress&&hash==='#practice-history')document.getElementById('practice-history')?.scrollIntoView?.({block:'start'});},[ready,progress,hash]);
 if(c.state.status==='error'||h.state.status==='error')return <><Heading name={progress?'Learning dashboard':'Learning History'} text="Your saved learning information."/><p role="alert">{c.state.status==='error'?c.state.error.message:h.state.status==='error'?h.state.error.message:''}</p><Button variant="outline" onClick={()=>{void c.refresh();void h.refresh();}}>Try again</Button></>;
 if(c.state.status!=='ready'||h.state.status!=='ready')return <p role="status">Loading learning records…</p>;
 const attempts=c.state.value.data.attempts,records=h.state.value.data,sets=c.state.value.data.sets;
 const byAttempt=new Map(attempts.map(a=>[`attempt-result:${a.id}`,a]));const recordIds=new Set(records.map(r=>r.id));const bySet=new Map(sets.map(s=>[s.id,s.title]));
 const groups=(()=>{
  const root=(a:Attempt)=>resolveActivity(a.questionSetId)?.testId??a.questionSetId;
  const rootTitle=(a:Attempt)=>bySet.get(root(a))??a.title.replace(/ · (?:Passage|Part) \d+$/,'');
  const map=new Map<string,{title:string;skill:string;rows:{id:string;date:number;duration?:number;raw?:number;a?:Attempt;partLabel?:string;status:'in_progress'|'completed'}[]}>();
  for(const record of records){
   const a=byAttempt.get(record.id);
   const key=a?root(a):`${record.skill}:${record.title}`;
   const group=map.get(key)??{title:a?rootTitle(a):record.title,skill:record.skill,rows:[]};
   group.rows.push({id:record.id,date:record.timestamp,duration:record.durationSeconds??a?.durationSeconds,raw:record.score,a,partLabel:a?.partLabel,status:a?.status??'completed'});
   map.set(key,group);
  }
  for(const a of attempts.filter(x=>x.status==='completed'&&!recordIds.has(`attempt-result:${x.id}`))){
   const key=root(a);const group=map.get(key)??{title:rootTitle(a),skill:a.skill??'Reading',rows:[]};
   group.rows.push({id:a.id,date:a.startedAt??0,duration:a.durationSeconds,a,partLabel:a.partLabel,status:'completed'});map.set(key,group);
  }
  for(const a of attempts.filter(x=>x.status==='in_progress')){
   const key=root(a);
   const group=map.get(key)??{title:rootTitle(a),skill:a.skill??'Reading',rows:[]};
   group.rows.push({id:a.id,date:a.startedAt??0,duration:a.durationSeconds,a,partLabel:a.partLabel,status:'in_progress'});
   map.set(key,group);
  }
  return [...map.values()].sort((a,b)=>Math.max(...b.rows.map(r=>r.date))-Math.max(...a.rows.map(r=>r.date)));
 })();
 const shown=groups.filter(g=>(filter==='All skills'||filter===g.skill)&&g.title.toLowerCase().includes(deferredSearch.trim().toLowerCase()));
 const dashboardRows=groups.flatMap(g=>g.rows.filter(r=>r.a?.status==='completed'||(r.status==='completed'&&r.raw!==undefined)).map(r=>({id:r.a?.id??r.id,skill:g.skill,date:r.date,duration:r.duration,status:r.status})));
 if(progress)return <StudentDashboardView name={name} targets={<LearningTargetsCard/>} activity={<DashboardActivity rows={dashboardRows}/>}>
 <HistoryAnalytics rows={groups.flatMap(g=>g.rows.map(r=>({id:r.id,title:g.title,skill:g.skill,date:r.date,duration:r.duration,partLabel:r.partLabel,status:r.status,attempt:r.a,raw:r.raw})))} sets={sets}/>
 </StudentDashboardView>;
 return <section className="bu-learning-overview"><Heading name="Learning History" text="Review your saved attempts and results."/>
<div className="bu-history-filter"><label>Search tests<input type="search" className="inp" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search by test title"/></label><div className="ds-history-tabs" role="group" aria-label="Filter practice history">{['All skills',...skills].map(s=><button type="button" key={s} aria-pressed={filter===s} onClick={()=>setFilter(s)}>{s}</button>)}</div><span>{shown.length} tests</span></div>{shown.map((g,i)=><LearningHistoryGroup title={g.title} skill={g.skill} key={`${g.skill}:${g.title}:${i}`}>{g.rows.sort((a,b)=>b.date-a.date).map(r=><tr key={r.id}><td><div className="bu-cell-stack"><strong>{r.date?date(r.date):'—'}</strong><div className="bu-history-tags"><span>Practice</span>{r.partLabel&&<span>{r.partLabel}</span>}{r.status==='in_progress'&&<StatusBadge status="In progress"/>}</div></div></td><td>{resultText(r.a,r.raw)}</td><td>{elapsed(r.duration)}</td><td>{r.a?<Link className="bu-table-link" to={url(r.a)}>{r.status==='completed'?'View details':'Continue'}</Link>:r.id.startsWith('attempt-result:')&&(g.skill==='Reading'||g.skill==='Listening')?<Link className="bu-table-link" to={`/workspace/student/practice/${g.skill.toLowerCase()}?attempt=${encodeURIComponent(r.id.slice(15))}`}>View details</Link>:<span className="bu-muted">Saved</span>}</td></tr>)}</LearningHistoryGroup>)}{!shown.length&&<div className="card">No matching learning records.</div>}</section>;
}
