import {ApiAdminApplications} from './ApiAdminApplications';
import {EditHistoryGrade} from './EditHistoryGrade';
import type {OwnedGrade} from '../services/domain/contracts';
import {RepositoryNotesPage} from './RepositoryNotesPage';
import {WorkspaceHelpPage} from './WorkspaceSupportPages';
import {LearningOverview} from './LearningOverview';
import {TeacherDashboard} from './TeacherDashboard';
import {AdminOverview} from './AdminOverview';
import { useEffect, useId, useRef, useState } from 'react';
import {notificationTarget} from '../services/domain/notificationTarget';
import { Navigate,useNavigate } from 'react-router-dom';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { useAuth } from '../hooks/useAuth';
import { useRepositoryAccess } from '../contexts/RepositoryIntegrationContext';
import { useRepositoryQuery, type RepositoryQueryState } from '../hooks/useRepositoryQuery';
import { failure, type OwnedStudyTask, type Result, type Commit, type DomainError } from '../services/domain/contracts';
import type { Revisioned, WorkspaceReads } from '../services/repositories/revisionAccess';
import type { AppRole } from '../types/common';
import { Empty, GradingHistoryView, Heading, HistoryView, StudentHomeView, StudyPlanView, workspaceDate } from './WorkspaceViews';
import { RepositoryAccounts, RepositoryApplications } from './RepositoryAdminPages';
import { RepositoryPracticePage } from './RepositoryPracticePage';
import { ProfilePage } from './ProfilePage';
import { QuestionBankInventory } from './QuestionBankInventory';

const notes = (r: WorkspaceReads) => r.learning.notes();
const plan = (r: WorkspaceReads) => r.learning.plan();
const history = (r: WorkspaceReads) => r.learning.history();
const grades = (r: WorkspaceReads) => r.grading.mine();
const notifications = (r: WorkspaceReads) => r.notifications.mine();
const posts = (r: WorkspaceReads) => r.forum.list();

export function hasRepositoryWorkspace(role: AppRole, section: string, practiceEnabled = false, runtimeEnabled = false) {
  if (runtimeEnabled && (section === 'help' || (role==='admin'&&section==='help-management') || section === 'settings' || section === 'account' || section === 'notifications' || (role === 'admin' && (section === '' || section === 'question-bank')) || (role === 'student' && (section === 'reading'||section === 'listening') && practiceEnabled))) return true;
  return role === 'student' ? (['', 'notes', 'study-plan', 'history', 'notifications'].includes(section) || ((section === 'mocks'||section==='progress') && practiceEnabled))
    : role === 'teacher' ? ['', 'grading-history'].includes(section) : ['users', 'teachers', 'applications'].includes(section);
}
function ReadState({ name, states, retry }: { name: string; states: RepositoryQueryState<unknown>[]; retry: () => void }) {
  const failed = states.find((s) => s.status === 'error');
  return <><Heading name={name} text="Your saved learning and teaching information."/>
    {failed?.status === 'error' ? <Card className="workspace-empty"><p role="alert">{failed.error.message}</p>
      <Button variant="outline" onClick={retry}>Try again</Button></Card> : <Card className="workspace-empty"><p role="status">Loading your information…</p></Card>}</>;
}
function RepositoryStudentHome(){const {user}=useAuth();const access=useRepositoryAccess();return access.practiceEnabled?<LearningOverview progress name={user?.name}/>:<LegacyStudentHome/>;}
function LegacyStudentHome() {
  const { user } = useAuth(); const access = useRepositoryAccess(); const n = useRepositoryQuery(notes); const p = useRepositoryQuery(plan);
  const h = useRepositoryQuery(history); const updates = useRepositoryQuery(notifications);
  if (n.state.status !== 'ready' || p.state.status !== 'ready' || h.state.status !== 'ready' || updates.state.status !== 'ready')
    return <ReadState name="Your learning" states={[n.state, p.state, h.state, updates.state]} retry={() => { void n.refresh(); void p.refresh(); void h.refresh(); void updates.refresh(); }}/>
  return <StudentHomeView practiceLink={access.runtimeEnabled ? { to: "/workspace/student/practice/reading", label: "Practise Reading" } : undefined} name={user?.name} notesCount={n.state.value.data.length} plan={p.state.value.data} history={h.state.value.data}
    unreadCount={updates.state.value.data.filter((item) => !item.readBy.includes(user?.id ?? '')).length}/>;
}
function RepositoryHistory(){const access=useRepositoryAccess();return access.practiceEnabled?<LearningOverview/>:<LegacyHistory/>;}
function LegacyHistory() {
  const q = useRepositoryQuery(history);
  return q.state.status === 'ready' ? <HistoryView history={q.state.value.data}/>
    : <ReadState name="Learning History" states={[q.state]} retry={() => { void q.refresh(); }}/>;
}
type Plan = Record<string, OwnedStudyTask[]>;
interface TaskEdit { id: string; done: boolean; base: Revisioned<Plan> }
function RepositoryStudyPlan() {
  const access = useRepositoryAccess(); const q = useRepositoryQuery(plan); const errorId = useId();
  const active = useRef(false); const busy = useRef(false);
  const [pending, setPending] = useState(false); const [edit, setEdit] = useState<TaskEdit | null>(null);
  const [error, setError] = useState<DomainError | null>(null); const [saved, setSaved] = useState(false);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  async function save(intent: TaskEdit) {
    if (busy.current || !active.current) return;
    busy.current = true; setPending(true); setEdit(intent); setError(null); setSaved(false);
    let result: Result<Commit<OwnedStudyTask>>;
    try { result = await access.repositories.learning.setTaskDone(intent.id, intent.done,
      { expectedRevision: intent.base.revision, operationId: crypto.randomUUID() }); }
    catch { result = failure('storage-write-failed', 'Your study plan could not be saved. Please try again.', true); }
    busy.current = false;
    // A late committed operation is not undone or described as cancelled. Its
    // former-account data/message simply has no place in this unmounted tree.
    if (!active.current) return;
    setPending(false);
    if (!result.ok) { setError(result.error); return; }
    const committed = result.value;
    const data = Object.fromEntries(Object.entries(intent.base.data).map(([day, tasks]) =>
      [day, tasks.map((task) => task.id === committed.value.id ? committed.value : task)]));
    q.acceptCommit({ data, revision: committed.revision }); setEdit(null); setSaved(true);
  }
  if (q.state.status !== 'ready') return <ReadState name="Study Plan" states={[q.state]} retry={() => { void q.refresh(); }}/>
  const observed = q.state.value;
  return <StudyPlanView plan={observed.data} pending={pending || edit !== null}
    checked={(id, current) => edit?.id === id ? edit.done : current} errorId={error ? errorId : undefined}
    onToggle={(id, done) => { if (typeof id === 'string') void save({ id, done, base: observed }); }}
    feedback={<>
      {pending && <p role="status">Saving your study plan…</p>}
      {saved && <p role="status">Your study plan has been saved.</p>}
      {error && <Card className="workspace-empty"><p role="alert" id={errorId}>{error.code === 'conflict'
        ? 'Your study plan has changed. Reload the saved plan before trying again.' : error.message}</p>
        <div className="workspace-actions">{error.code !== 'conflict' && edit && <Button variant="outline" onClick={() => { void save(edit); }}>Retry save</Button>}
          <Button variant="outline" onClick={() => { setEdit(null); setError(null); setSaved(false); void q.refresh(); }}>Reload saved plan</Button></div></Card>}
    </>}/>;
}
function RepositoryTeacherHome() {
  const g = useRepositoryQuery(grades); const forum = useRepositoryQuery(posts);
  const access=useRepositoryAccess();const [queue,setQueue]=useState<import('../services/domain/contracts').OwnedForumPost[]>([]),[queueError,setQueueError]=useState('');
  useEffect(()=>{let active=true;if(access.apiGradingQueue)void access.apiGradingQueue().then(r=>{if(active){if(r.ok)setQueue(r.value.data);else setQueueError(r.error.message);}});return()=>{active=false;};},[access]);
  if (g.state.status !== 'ready' || forum.state.status !== 'ready') return <ReadState name="Teacher / Volunteer Home" states={[g.state, forum.state]}
    retry={() => { void g.refresh(); void forum.refresh(); }}/>
  // In the local mock only, the visible forum projection supplies the grading queue.
  // No legacy snapshots or live grading API are used.
  return <TeacherDashboard grades={g.state.value.data} posts={forum.state.value.data} queue={access.apiTransport?queue:undefined} queueError={queueError}/>;
}
function RepositoryGradingHistory() {
  const q = useRepositoryQuery(grades);
  const [editing,setEditing]=useState<{grade:OwnedGrade;revision:number}|null>(null);
  return q.state.status === 'ready' ? <><GradingHistoryView grades={q.state.value.data} onEdit={id=>{if(q.state.status==='ready'){const g=q.state.value.data.find(x=>x.id===id&&x.ownFeedbackEditable);if(g)setEditing({grade:g,revision:q.state.value.revision});}}}/>{editing&&<EditHistoryGrade grade={editing.grade} revision={editing.revision} onClose={()=>setEditing(null)} onSaved={()=>{setEditing(null);void q.refresh();}}/>}</>
    : <ReadState name="Grading History" states={[q.state]} retry={() => { void q.refresh(); }}/>;
}
function RepositoryNotifications() {
  const q=useRepositoryQuery(notifications),access=useRepositoryAccess(),{user}=useAuth(),navigate=useNavigate();
  const [error,setError]=useState(''),[pending,setPending]=useState(false);
  async function open(id:string,route?:string,entity?:string){
   if(q.state.status!=='ready'||!user||pending)return;setPending(true);setError('');
   try{const result=await access.repositories.notifications.markRead(id,{expectedRevision:q.state.value.revision,operationId:crypto.randomUUID()});if(!result.ok){setError(result.error.message);return;}void q.refresh();const target=notificationTarget(user.role,route,entity);if(target)navigate(target);}catch{setError('Unable to open notification. Try again.');}finally{setPending(false);}
  }
  if(q.state.status!=='ready')return <ReadState name="Notifications" states={[q.state]} retry={()=>void q.refresh()}/>;
  return <><Heading name="Notifications" text="Updates about your learning and community activity."/>{error&&<p role="alert">{error}</p>}
   {q.state.value.data.length?<section className="card bu-notification-page">{[...q.state.value.data].sort((a,b)=>b.createdAt-a.createdAt).map(item=><button type="button" key={item.id} className={'notification-item '+(item.readBy.includes(user?.id??'')?'is-read':'is-unread')} disabled={pending} onClick={()=>void open(item.id,item.relatedRoute,item.relatedEntityId)}><span className="notification-status-dot"/><span className="notification-item-copy"><strong>{item.content}</strong><small>{workspaceDate(item.createdAt)}</small></span>{user&&notificationTarget(user.role,item.relatedRoute,item.relatedEntityId)&&<span aria-hidden="true">›</span>}</button>)}</section>:<Empty>You are all caught up.</Empty>}</>;
}
export function RepositoryWorkspacePage({ role, section }: { role: AppRole; section: string }) {
 const access=useRepositoryAccess();
  if (section === 'help') return <WorkspaceHelpPage admin={role==='admin'}/>;
  if (role==='admin'&&section==='help-management') return <WorkspaceHelpPage admin/>;
  if (section === 'settings') return <Navigate to={`/workspace/${role}/account`} replace/>;
  if (section === 'account') return <ProfilePage/>;
  if (section === 'notifications') return <RepositoryNotifications/>;
  if (role === 'admin' && section === '') return <AdminOverview/>;
  if (role === 'admin' && section === 'question-bank') return <QuestionBankInventory/>;
  if(role==='admin'&&access.apiTransport&&(section==='applications'||section==='teachers'))return <ApiAdminApplications/>;
  if (role === 'admin') return section === 'applications' && !access.runtimeEnabled ? <RepositoryApplications/> : <RepositoryAccounts teachers={section === 'teachers'||section==='applications'}/>;
  if (role === 'teacher') return section === '' ? <RepositoryTeacherHome/> : <RepositoryGradingHistory/>;
  switch (section) {
    case 'listening': return <RepositoryPracticePage key="Listening" skill="Listening"/>;
    case 'reading':
    case 'mocks': return <RepositoryPracticePage key="Reading"/>;
    case 'notes': return <RepositoryNotesPage/>;
    case 'study-plan': return <RepositoryStudyPlan/>;
    case 'history': return <RepositoryHistory/>;
    case 'progress': return <Navigate to="/workspace/student" replace/>;
    case 'notifications': return <RepositoryNotifications/>;
    default: return <RepositoryStudentHome/>;
  }
}
