import {LearningOverview} from './LearningOverview';
import {TeacherDashboard} from './TeacherDashboard';
import {AdminOverview} from './AdminOverview';
import { useEffect, useId, useRef, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { useAuth } from '../hooks/useAuth';
import { useRepositoryAccess } from '../contexts/RepositoryIntegrationContext';
import { useRepositoryQuery, type RepositoryQueryState } from '../hooks/useRepositoryQuery';
import { failure, type OwnedStudyTask, type Result, type Commit, type DomainError } from '../services/domain/contracts';
import type { Revisioned, WorkspaceReads } from '../services/repositories/revisionAccess';
import type { AppRole } from '../types/common';
import { Empty, GradingHistoryView, Heading, HistoryView, NotesView, StudentHomeView, StudyPlanView, workspaceDate } from './WorkspaceViews';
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
  if (runtimeEnabled && (section === 'settings' || section === 'account' || section === 'notifications' || (role === 'admin' && (section === '' || section === 'question-bank')) || (role === 'student' && (section === 'reading'||section === 'listening') && practiceEnabled))) return true;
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
function RepositoryNotes() {
  const q = useRepositoryQuery(notes);
  if (q.state.status === 'error' && q.state.error.code === 'unsupported') return <NotesView notes={[]} unavailable/>;
  return q.state.status === 'ready' ? <NotesView notes={q.state.value.data}/>
    : <ReadState name="Notes" states={[q.state]} retry={() => { void q.refresh(); }}/>;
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
  const apiMode = Boolean(useRepositoryAccess().apiTransport);
  const g = useRepositoryQuery(grades); const forum = useRepositoryQuery(posts);
  if (apiMode) return <TeacherDashboard grades={[]} posts={[]} unavailable/>;
  if (g.state.status !== 'ready' || forum.state.status !== 'ready') return <ReadState name="Teacher / Volunteer Home" states={[g.state, forum.state]}
    retry={() => { void g.refresh(); void forum.refresh(); }}/>
  // There is no approved submission-list repository in the accepted contract.
  // Do not mix legacy snapshots into this isolated authoritative composition.
  return <TeacherDashboard grades={g.state.value.data} posts={forum.state.value.data}/>;
}
function RepositoryGradingHistory() {
  const q = useRepositoryQuery(grades);
  if (q.state.status === 'error' && q.state.error.code === 'unsupported') return <GradingHistoryView grades={[]} unavailable/>;
  return q.state.status === 'ready' ? <GradingHistoryView grades={q.state.value.data}/>
    : <ReadState name="Grading History" states={[q.state]} retry={() => { void q.refresh(); }}/>;
}
function RepositoryNotifications() {
  const q = useRepositoryQuery(notifications);
  if (q.state.status === 'error' && q.state.error.code === 'unsupported') return <>
    <Heading name="Notifications" text="Updates about your learning and community activity." action={<Button variant="outline" disabled>Mark all as read</Button>}/>
    <Empty>Notifications are unavailable in API mode.</Empty>
  </>;
  if (q.state.status !== 'ready') return <ReadState name="Notifications" states={[q.state]} retry={() => { void q.refresh(); }}/>
  return <><Heading name="Notifications" text="Updates about your learning and community activity."/>
    {q.state.value.data.length ? <section className="workspace-card-list">{q.state.value.data.map((item) => <Card key={item.id}>
      <b>{item.content}</b><small>{workspaceDate(item.createdAt)}</small></Card>)}</section> : <Empty>You are all caught up.</Empty>}</>;
}
export function RepositoryWorkspacePage({ role, section }: { role: AppRole; section: string }) {
  if (section === 'settings') return <Navigate to={`/workspace/${role}/account`} replace/>;
  if (section === 'account') return <ProfilePage/>;
  if (section === 'notifications') return <RepositoryNotifications/>;
  if (role === 'admin' && section === '') return <AdminOverview/>;
  if (role === 'admin' && section === 'question-bank') return <QuestionBankInventory/>;
  if (role === 'admin') return section === 'applications' ? <RepositoryApplications/> : <RepositoryAccounts teachers={section === 'teachers'}/>;
  if (role === 'teacher') return section === '' ? <RepositoryTeacherHome/> : <RepositoryGradingHistory/>;
  switch (section) {
    case 'listening': return <RepositoryPracticePage key="Listening" skill="Listening"/>;
    case 'reading':
    case 'mocks': return <RepositoryPracticePage key="Reading"/>;
    case 'notes': return <RepositoryNotes/>;
    case 'study-plan': return <RepositoryStudyPlan/>;
    case 'history': return <RepositoryHistory/>;
    case 'progress': return <Navigate to="/workspace/student" replace/>;
    case 'notifications': return <RepositoryNotifications/>;
    default: return <RepositoryStudentHome/>;
  }
}
