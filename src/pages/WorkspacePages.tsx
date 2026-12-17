import {RepositoryForum} from './RepositoryForum';
import {ModerationPage} from './ModerationPage';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useState } from 'react';
import type { AppRole } from '../types/common';
import { useAppData } from '../hooks/useAppData';
import { useAuth } from '../hooks/useAuth';
import { appDataService } from '../services/appDataService';
import { canReadForumPost, canReadForumVisibility } from '../services/domain/forumPolicy';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { useToast } from '../components/ui/Toast';
import { useOptionalRepositoryAccess } from '../contexts/RepositoryIntegrationContext';
import { hasRepositoryWorkspace, RepositoryWorkspacePage } from './RepositoryWorkspacePages';
import { Empty, Heading, StudentHomeView, NotesView, HistoryView, StudyPlanView, TeacherHomeView, GradingHistoryView } from './WorkspaceViews';
import { ApiProfilePage } from './ProfilePage';
import { Feedback } from '../components/ui/Feedback';
import { ApiPracticeCataloguePage } from './ApiPracticeCataloguePage';
import { ApiPracticeAttemptPage } from './ApiPracticeAttemptPage';
import { ApiQuestionBank } from './ApiQuestionBank';
import { ApiStudentHome } from './ApiPracticeHistory';
import { MockTestsPage, PracticeLibraryPage } from './GuestPracticePages';
import { HelpCenterPage } from './PublicPages';

const title = (value: string) => value.split('-').map((word) => word[0].toUpperCase() + word.slice(1)).join(' ');
const date = (value: number) => new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(value);
export function WorkspacePage({ role }: { role: AppRole }) {
  const { pathname, search } = useLocation(); const part = pathname.split('/').at(-1) ?? ''; const base = `/workspace/${role}`;
  const access = useOptionalRepositoryAccess(); const section = pathname === base ? '' : part;
  if (access?.apiTransport) {
    const page = pathname.replace(/\/+$/, '').slice(base.length + 1).toLowerCase();
    if (role === 'student' && !page && access.practiceAttempts) return <ApiStudentHome repository={access.practiceAttempts}/>;
    if (page === 'account' || page === 'settings') return <ApiProfilePage/>;
    if (page === 'help') return <HelpCenterPage/>;
    if (page === 'forum') return <RepositoryForum/>;
    if (role === 'admin' && page === 'moderation') return <ModerationPage/>;
    if (role === 'admin' && page === 'question-bank') return <ApiQuestionBank/>;
    if (role === 'student' && (page === 'practice/reading' || page === 'practice/listening')) {
      const skill = page === 'practice/reading' ? 'Reading' : 'Listening';
      const attemptId = new URLSearchParams(search).get('attempt');
      if (attemptId !== null) return <ApiPracticeAttemptPage id={attemptId} skill={skill}/>;
      return <ApiPracticeCataloguePage key={skill} skill={skill}/>;
    }
    if (role === 'student' && page === 'practice/writing') return <PracticeLibraryPage skill="Writing"/>;
    if (role === 'student' && page === 'practice/speaking') return <PracticeLibraryPage skill="Speaking"/>;
    if (role === 'student' && page === 'mocks') return <MockTestsPage/>;
    if (hasRepositoryWorkspace(role, section, true, true)) return <RepositoryWorkspacePage role={role} section={section}/>;
    const feature = page === 'quality' ? 'Quality Monitoring' : page === 'help-management' ? 'Help Center' : title(page);
    return <><Heading name={feature} text=""/><Card className="workspace-summary">
      <h2>{feature}</h2><Feedback tone="info">Management data and actions are unavailable in API mode.</Feedback>
    </Card></>;
  }
  if (access && section === 'forum') return <RepositoryForum/>;
  if (access && role === 'admin' && section === 'moderation') return <ModerationPage/>;
  if (access) {

    if (access.runtimeEnabled && role === 'student' && section === 'mocks') return <><Heading instructions name="Mock Tests" text="Timed mock exams are not available yet."/><Link className="btn b1" to="/workspace/student/practice/reading">Practise Reading</Link></>;
    if (hasRepositoryWorkspace(role, section, access.practiceEnabled === true, access.runtimeEnabled === true)) return <RepositoryWorkspacePage role={role} section={section}/>;
    return <><Heading instructions name="Page unavailable" text="This page is not available here yet."/>
      <Link className="btn b4" to={base}>Back to your workspace</Link></>;
  }
  if (pathname === base) return role === 'student' ? <StudentHome/> : role === 'teacher' ? <TeacherHome/> : <AdminHome/>;
  if (role === 'student') return part === 'mocks' ? <StudentMocks/> : <StudentPage section={part}/>;
  return role === 'teacher' ? <TeacherPage section={part}/> : <AdminPage section={part}/>;
}

function StudentHome() {
  const { data } = useAppData(); const { user } = useAuth();
  return <StudentHomeView name={user?.name} history={data.practiceHistory.filter((item) => item.userId === user?.id)}
    notesCount={data.notes.length} plan={data.studyPlan}
    unreadCount={data.notifications.filter((item) => item.recipientId === user?.id && !item.readBy.includes(user?.id ?? '')).length}/>;
}

function StudentMocks() {
  const { data, refresh } = useAppData(); const { user } = useAuth(); const { showToast } = useToast();
  const navigate = useNavigate(); const [searchParams] = useSearchParams();
  const [query, setQuery] = useState('');
  const tests = data.questionBank.filter((item) => (item.skill === 'Mock Test' || (item.skill === 'Reading' && item.questionCount === 40)) && (item.status === 'Published' || item.skill === 'Mock Test') && item.title.toLowerCase().includes(query.toLowerCase()));
  const start = (testTitle: string) => { if (!user) return; const attemptId = `attempt-${crypto.randomUUID()}`; appDataService.update((current) => ({ ...current, practiceHistory: [{ id: attemptId, userId: user.id, skill: 'Mock Test', title: testTitle, timestamp: Date.now(), durationSeconds: 0 }, ...current.practiceHistory] })); refresh(); navigate(`/workspace/student/mocks?attempt=${attemptId}`); };
  const attempt = searchParams.get('attempt');
  if (attempt) { const record = data.practiceHistory.find((item) => item.id === attempt && item.userId === user?.id); return <MockTestSession title={record?.title ?? 'Mock Test'} onFinish={() => { showToast('Your test attempt has been submitted to your learning history.', 'success'); navigate('/workspace/student/history'); }}/>; }
  return <><Heading name="Mock Tests" text="Choose a full-length or skill-focused test, then resume it from your learning history."/><div className="workspace-filter"><label>Find a test<input className="inp" type="search" placeholder="Search mock tests" value={query} onChange={(event) => setQuery(event.target.value)} /></label><span>{tests.length} available tests</span></div><section className="workspace-card-list">{tests.map((test) => <Card key={test.id} className="mock-test-card"><div><span className="status-badge">{test.skill === 'Mock Test' ? 'Full mock' : `${test.skill} focus`}</span><h2>{test.title}</h2><p>{test.source ?? 'BandUp IELTS'} · {test.durationMinutes ?? 60} minutes · {test.questionCount ?? 40} questions</p></div><div className="workspace-actions"><Button variant="outline" onClick={() => showToast('Review the test information and start when you are ready.', 'info')}>View details</Button><Button onClick={() => start(test.title)}>Start test</Button></div></Card>)}</section>{!tests.length && <Empty>There are no tests matching the selected filters.</Empty>}</>;
}

function MockTestSession({ title, onFinish }: { title: string; onFinish: () => void }) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const questions = ['What is the main purpose of the speaker?', 'Which detail is mentioned in the passage?', 'What does the writer suggest as the next step?'];
  return <><Heading instructions name={title} text="Mock test in progress. Answer each question, then submit your attempt when you are ready." action={<Link className="btn b4" to="/workspace/student/mocks">Exit test</Link>}/><Card className="workspace-summary"><div className="status-badge">In progress · 60 minutes</div><h2>Reading section</h2><p>Read the questions below and select the best answer. Your attempt remains in your learning history after submission.</p>{questions.map((question, index) => <fieldset className="mock-question" key={question}><legend>{index + 1}. {question}</legend>{['A', 'B', 'C', 'D'].map((option) => <label key={option}><input type="radio" name={`question-${index}`} value={option} checked={answers[String(index)] === option} onChange={() => setAnswers((current) => ({ ...current, [String(index)]: option }))}/>{option}</label>)}</fieldset>)}<div className="workspace-actions"><Button onClick={onFinish}>Submit test</Button><Link className="btn b4" to="/workspace/student/mocks">Save and exit</Link></div></Card></>;
}

function StudentPage({ section }: { section: string }) {
  const { data, refresh } = useAppData(); const { user } = useAuth();
  if (section === 'notifications') { const rows = data.notifications.filter((item) => item.recipientId === user?.id || item.recipientId === 'all:student'); return <><Heading name="Notifications" text="Updates about your learning and community activity."/>{rows.length ? <section className="workspace-card-list">{rows.map((item) => <Card key={item.id}><b>{item.content}</b><small>{date(item.createdAt)}</small></Card>)}</section> : <Empty>You are all caught up.</Empty>}</>; }
  if (section === 'notes') return <NotesView notes={data.notes}/>;
  if (section === 'history') return <HistoryView history={data.practiceHistory.filter((item) => item.userId === user?.id)}/>;
  if (section === 'study-plan') {
    const toggle = (id: string | number) => {
      appDataService.update((current) => ({ ...current, studyPlan: Object.fromEntries(Object.entries(current.studyPlan)
        .map(([day, tasks]) => [day, tasks.map((task) => task.id === id ? { ...task, done: !task.done } : task)])) })); refresh();
    };
    return <StudyPlanView plan={data.studyPlan} onToggle={toggle}/>;
  }
  if (section === 'forum') return <><Heading name="Forum" text="Ask questions, share your learning, and get constructive feedback."/><PostList posts={data.forumPosts.filter((post) => canReadForumPost(user?.role ?? 'guest', user?.id ?? null, post))}/></>;
  const name = section === 'progress' ? 'Learning Progress' : title(section); return <><Heading name={name} text={`Manage your ${name.toLowerCase()} and keep your learning organised.`}/><Card className="workspace-summary"><h2>{name}</h2><p>Your saved learning information is kept consistently across this workspace.</p>{section === 'account' && <Link className="btn b1" to="/workspace/student/settings">Account settings</Link>}</Card></>;
}

function PostList({ posts }: { posts: ReturnType<typeof useAppData>['data']['forumPosts'] }) { return <section className="workspace-card-list">{posts.map((post) => <Card key={post.id}><span className="status-badge">{post.skill ?? 'Community'}</span><h2>{post.title}</h2><p>{post.body}</p><small>By {post.authorName ?? 'BandUp member'} · {date(post.createdAt ?? Date.now())}</small></Card>)}</section>; }

function TeacherHome() {
  const { data } = useAppData(); const { user } = useAuth();
  const queue = data.submissions.filter((item) => ['queued', 'accepted', 'in_review'].includes(item.status) &&
    canReadForumVisibility(user?.role ?? 'guest', user?.id ?? null, item.studentId, item.visibility));
  return <TeacherHomeView queue={queue} grades={data.grading}
    discussionCount={data.forumPosts.filter((post) => canReadForumPost(user?.role ?? 'guest', user?.id ?? null, post)).length}/>;
}

function TeacherPage({ section }: { section: string }) { const { data } = useAppData(); const { user } = useAuth(); if (section === 'forum') return <><Heading name="Forum" text="Writing and Speaking discussions where your feedback can help learners."/><PostList posts={data.forumPosts.filter((post) => canReadForumPost(user?.role ?? 'guest', user?.id ?? null, post) && (post.skill === 'Writing' || post.skill === 'Speaking'))}/></>; if (section === 'grading-history') return <GradingHistoryView grades={data.grading}/>; return <><Heading name={title(section)} text="Stay up to date with your teaching and community activity."/><Empty>No new items require action.</Empty></>; }

function AdminHome() { const { data } = useAppData(); return <><Heading intro name="Administrator Home" text="Monitor member activity, applications, community content, and learning resources."/><section className="workspace-stat-grid"><Card><b>{data.users.length}</b><span>member accounts</span></Card><Card><b>{data.applications.filter((item) => item.status === 'pending').length}</b><span>pending applications</span></Card><Card><b>{data.forumReports.filter((item) => item.status === 'open').length}</b><span>open reports</span></Card></section><section className="workspace-grid"><Card><h2>Pending volunteer applications</h2><Link className="btn b1" to="/workspace/admin/applications">Review applications</Link></Card><Card><h2>Content and question bank</h2><Link className="btn b4" to="/workspace/admin/question-bank">Manage question bank</Link></Card></section></>; }

function AdminPage({ section }: { section: string }) { const { data, refresh, updateUser } = useAppData(); const { user } = useAuth(); const { showToast } = useToast(); if (section === 'applications') { const decide = (id: string, approved: boolean) => { appDataService.update((current) => ({ ...current, applications: current.applications.map((item) => item.id === id ? { ...item, status: approved ? 'approved' : 'rejected', decidedAt: Date.now() } : item), users: current.users.map((user) => user.id === id ? { ...user, status: approved ? 'active' : 'blocked' } : user) })); refresh(); showToast(approved ? 'Application approved.' : 'Application declined.', 'success'); }; return <><Heading name="Applications" text="Review Teacher / Volunteer applications and their supporting evidence."/>{data.applications.length ? <section className="workspace-card-list">{data.applications.map((item) => <Card key={item.id}><span className="status-badge">{item.status}</span><h2>{item.first} {item.last}</h2><p>{item.email} · {item.qualification}</p><small>{item.evidence ? 'Supporting evidence attached' : 'No supporting evidence'}</small>{item.status === 'pending' && <div className="workspace-actions"><Button onClick={() => decide(item.id, true)}>Approve</Button><Button variant="destructive" onClick={() => decide(item.id, false)}>Decline</Button></div>}</Card>)}</section> : <Empty>There are no volunteer applications awaiting review.</Empty>}</>; }
  if (section === 'users' || section === 'teachers') { const rows = data.users.filter((user) => section === 'teachers' ? user.role === 'teacher' : user.role === 'student'); return <><Heading name={section === 'users' ? 'User Management' : 'Teacher Management'} text="Review account status and manage access."/><section className="workspace-card-list">{rows.map((account) => <Card key={account.id} className="account-row"><div><h2>{account.name}</h2><p>{account.email ?? account.id} · {account.status}</p></div><Button variant="outline" onClick={() => { updateUser(account.id, { status: account.status === 'blocked' ? 'active' : 'blocked' }); showToast(account.status === 'blocked' ? 'Account restored.' : 'Account blocked.', 'success'); }}>{account.status === 'blocked' ? 'Restore access' : 'Block account'}</Button></Card>)}</section></>; }
  if (section === 'question-bank') return <><Heading name="Question Bank" text="Manage available IELTS practice and mock test materials."/><section className="workspace-card-list">{data.questionBank.map((item) => <Card key={item.id}><span className="status-badge">{item.status}</span><h2>{item.title}</h2><p>{item.skill} · {item.questionCount ?? 0} questions · {item.durationMinutes ?? 0} minutes</p></Card>)}</section></>;
  if (section === 'forum' || section === 'moderation') return <><Heading name={section === 'forum' ? 'Forum Management' : 'Moderation'} text="Review community content and reports."/><PostList posts={data.forumPosts.filter((post) => canReadForumPost(user?.role ?? 'guest', user?.id ?? null, post, 'moderation'))}/></>;
  const name = title(section); return <><Heading name={name} text={`Review ${name.toLowerCase()} across the BandUp IELTS workspace.`}/><Card className="workspace-summary"><h2>{name}</h2><p>Management information is kept in one consistent data source.</p></Card></>;
}
