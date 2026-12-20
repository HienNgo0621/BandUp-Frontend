import {Icon} from '../components/ui/Icon';
import {IconAction} from '../components/ui/IconAction';
import {CompactSelect} from '../components/ui/CompactSelect';
import {useState} from 'react';
import {PageHeader} from '../components/ui/DesignSystem';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Card } from '../components/ui/Card';
import type { LearningHistory, LearningNote, StudyPlan } from '../types/learning';
import type { GradingRecord } from '../types/grading';
import type { Submission } from '../types/submission';

export const workspaceDate = (value: number) => new Intl.DateTimeFormat('en', { dateStyle: 'medium' }).format(value);
export function Heading({ name, text, action, intro = false, instructions = false }: { name: string; text: string; action?: ReactNode; intro?: boolean; instructions?: boolean }) {return <><PageHeader title={name} description={instructions?undefined:text} action={action} compact={!intro} showDescription={false}/>{instructions&&<p className="bu-page-instructions">{text}</p>}</>;}
export function Empty({ children }: { children: ReactNode }) {
  return <Card className="workspace-empty"><p>{children}</p></Card>;
}
export function StudentHomeView({ name, history, notesCount, unreadCount, plan, practiceLink }: {
  name?: string; history: LearningHistory[]; notesCount: number; unreadCount: number; plan: StudyPlan; practiceLink?: { to: string; label: string };
}) {
  const recent = history.slice(0, 3); const tasks = Object.values(plan).flat().filter((task) => !task.done).slice(0, 3);
  return <>
    <Heading intro name={`Welcome back${name ? `, ${name.split(' ')[0]}` : ''}`} text="Pick up where you left off and keep building your IELTS confidence."
      action={<Link className="btn b1" to={practiceLink?.to ?? "/workspace/student/practice/reading"}>{practiceLink?.label ?? "Explore practice"}</Link>}/>
    <section className="workspace-stat-grid">
      <Card><b>{recent.length}</b><span>recent activities</span></Card>
      <Card><b>{notesCount}</b><span>saved notes</span></Card>
      <Card><b>{unreadCount}</b><span>unread updates</span></Card>
    </section>
    <section className="workspace-grid"><Card><h2>Continue learning</h2>{recent.length ? <ul className="workspace-list">{recent.map((item) =>
      <li key={item.id}><span><b>{item.title}</b><small>{item.skill} · {workspaceDate(item.timestamp)}</small></span><Link to="/workspace/student/history">Review</Link></li>)}</ul>
      : <Empty>Choose a practice activity to begin tracking your progress.</Empty>}</Card>
      <Card><h2>Today's study plan</h2>{tasks.length ? <ul className="workspace-list">{tasks.map((task) =>
        <li key={task.id}><span><b>{task.title}</b><small>{task.skill} · {task.minutes} min</small></span><Link to="/workspace/student/study-plan">View plan</Link></li>)}</ul>
        : <Empty>No unfinished study tasks are scheduled.</Empty>}</Card></section>
  </>;
}
export function NotesView({ notes }: { notes: LearningNote[] }) {
  return <><Heading name="Notes" text="Your saved vocabulary, grammar, and learning notes."/>
    {notes.length ? <section className="workspace-card-list">{notes.map((note) => <Card key={note.id}>
      <span className="status-badge">{note.type}</span><h2>{note.heading}</h2><p>{note.meaning}</p>{note.example && <small>{note.example}</small>}
    </Card>)}</section> : <Empty>You have no saved notes yet.</Empty>}</>;
}
export function HistoryView({ history }: { history: LearningHistory[] }) {
  return <><Heading name="Learning History" text="Review completed and in-progress activities."/>
    {history.length ? <section className="workspace-card-list">{history.map((item) => <Card key={item.id}><h2>{item.title}</h2>
      <p>{item.skill} · {workspaceDate(item.timestamp)}{item.score !== undefined ? ` · ${item.score} correct` : ''}</p>{item.id.startsWith('attempt-result:')&&(item.skill==='Reading'||item.skill==='Listening')&&<div className="bu-history-links"><Link className="btn b4" to={`/workspace/student/practice/${item.skill.toLowerCase()}?attempt=${encodeURIComponent(item.id.slice(15))}`}>View result</Link></div>}
    </Card>)}</section> : <Empty>Your practice activities will appear here.</Empty>}</>;
}
export function StudyPlanView({ plan, onToggle, pending = false, checked, errorId, feedback }: {
  plan: StudyPlan; onToggle: (id: string | number, done: boolean) => void; pending?: boolean;
  checked?: (id: string | number, saved: boolean) => boolean; errorId?: string; feedback?: ReactNode;
}) {
  return <><Heading name="Study Plan" text="Plan focused practice and mark completed learning tasks."/>{feedback}
    {Object.values(plan).some((tasks) => tasks.length) ? <section className="workspace-card-list">{Object.entries(plan).map(([day, tasks]) =>
      <Card key={day}><h2>{day}</h2><ul className="workspace-list">{tasks.map((task) => <li key={task.id}><label>
        <input type="checkbox" checked={checked ? checked(task.id, task.done) : task.done} disabled={pending}
          aria-describedby={errorId} onChange={(event) => onToggle(task.id, event.target.checked)}/>
        <span><b>{task.title}</b><small>{task.skill} · {task.minutes} min</small></span>
      </label></li>)}</ul></Card>)}</section> : <Empty>You have no study tasks yet.</Empty>}</>;
}
export function TeacherHomeView({ queue, grades, discussionCount }: {
  queue: Submission[] | null; grades: GradingRecord[]; discussionCount: number;
}) {
  return <><Heading intro name="Teacher / Volunteer Home" text="Review learner requests, contribute feedback, and follow your recent grading activity."/>
    <section className="workspace-stat-grid"><Card><b>{queue?.length ?? '—'}</b><span>submissions awaiting review</span></Card>
      <Card><b>{grades.length}</b><span>grading records</span></Card><Card><b>{discussionCount}</b><span>community discussions</span></Card></section>
    <section className="workspace-grid"><Card><h2>Ready to review</h2>{queue === null ? <Empty>Submission requests are unavailable.</Empty>
      : queue.length ? <ul className="workspace-list">{queue.map((item) => <li key={item.id}><span><b>{item.title}</b><small>{item.skill}</small></span>
        <Link to="/workspace/teacher/forum">Open</Link></li>)}</ul> : <Empty>No learner submissions are waiting at the moment.</Empty>}</Card>
      <Card><h2>Recent grading</h2>{grades.length ? <ul className="workspace-list">{grades.map((item) => <li key={item.id}>
        <span><b>Band {item.bandScore.toFixed(1)} feedback</b><small>{workspaceDate(item.createdAt)}</small></span></li>)}</ul>
        : <Empty>Your submitted feedback will appear here.</Empty>}</Card></section></>;
}
export function GradingHistoryView({ grades,onEdit }: { grades: (GradingRecord & {submissionPostId?:string;submissionTitle?:string;gradeEditable?:boolean;ownFeedbackEditable?:boolean})[];onEdit?:(id:string)=>void }) {
  const [search,setSearch]=useState(''),[order,setOrder]=useState('newest');
  const rows=grades.filter(g=>('Band '+g.bandScore.toFixed(1)+' '+g.feedback+' '+(g.submissionTitle??'')).toLowerCase().includes(search.trim().toLowerCase())).sort((a,b)=>order==='newest'?b.createdAt-a.createdAt:a.createdAt-b.createdAt);
  return <><Heading intro name="Grading History" text="A record of feedback you have provided to learners."/>
  <div className="bu-queue-metrics bu-grade-history-metrics"><div><small>Grading records</small><strong>{grades.length}</strong></div><div><small>Average band given</small><strong>{grades.length?(grades.reduce((n,g)=>n+g.bandScore,0)/grades.length).toFixed(1):'—'}</strong></div></div>
  <div className="card bu-queue-filters"><label>Search feedback<input className="inp" type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Band or feedback"/></label><label>Sort by<CompactSelect className="inp" value={order} onChange={e=>setOrder(e.target.value)}><option value="newest">Newest</option><option value="oldest">Oldest</option></CompactSelect></label></div>
    {rows.length ? <section className="workspace-card-list">{rows.map((item) => <Card key={item.id} className="bu-grade-history-record">
      <header className="bu-grade-record-head"><Icon name="file-text" size={20}/><h2>{item.submissionPostId?<Link className="bu-grade-title-link" to={'/workspace/teacher/forum?post='+encodeURIComponent(item.submissionPostId)}>{item.submissionTitle??'Submission feedback'}</Link>:item.submissionTitle??'Submission feedback'}</h2><small><Icon name="calendar" size={16}/>{workspaceDate(item.createdAt)}</small></header>
      <p className="bu-grade-record-feedback">{item.feedback || 'Feedback record saved.'}</p>
      <div className="bu-grade-record-meta"><strong>Band {item.bandScore.toFixed(1)}</strong>{item.rubricScores?.length===4&&<span className="bu-grade-criterion">Criterion: {item.rubricScores.map(n=>n.toFixed(1)).join(' · ')}</span>}{item.ownFeedbackEditable&&onEdit&&<IconAction iconOnly label="Edit grade" icon="pen-line" onClick={()=>onEdit(item.id)}/>}</div>
      {!item.submissionPostId&&<small className="bu-grade-record-note"><Icon name="info" size={16}/>This discussion is no longer visible. Feedback history is retained.</small>}</Card>)}</section>
      : <Empty>{grades.length?'No feedback records match your search.':'Your grading history will appear after you submit feedback.'}</Empty>}</>;
}
