import {render,screen,fireEvent,waitFor,within,act} from '@testing-library/react';
import {createMemoryRouter,RouterProvider,useSearchParams} from 'react-router-dom';
import {describe,it,expect,vi} from 'vitest';
import {AuthContext} from '../../contexts/AuthContext';
import {RepositoryIntegrationProvider} from '../../contexts/RepositoryIntegrationContext';
import {ToastProvider} from '../../components/ui/Toast';
import {repositoryHarness} from '../../test/repositoryHarness';
import {RepositoryForum} from '../RepositoryForum';
import {AdminOverview} from '../AdminOverview';
import {ModerationPage} from '../ModerationPage';
import {RepositoryAccounts} from '../RepositoryAdminPages';
import {GradingHistoryView} from '../WorkspaceViews';
import {MockSubjectiveLibrary} from '../MockSubjectivePractice';
import type {ReactNode} from 'react';
function ForumRoute(){const [p]=useSearchParams();return <RepositoryForum key={p.get('post')??'feed'} initialPostId={p.get('post')??undefined}/>;}
function mount(element:ReactNode,path:string,h=repositoryHarness(),user=h.fixture.users[0]){
 const router=createMemoryRouter(path.includes('/practice/')?[{path:'/workspace/student/practice/:skill',element},{path:'/workspace/student/forum',element:<ForumRoute/>}]:[{path:'*',element}],{initialEntries:[path]});
 const view=render(<AuthContext.Provider value={{user,role:user.role,isAuthenticated:true,login:async()=>({ok:false,reason:'unavailable'}),logout:vi.fn()}}><RepositoryIntegrationProvider createAccess={h.createAccess}><ToastProvider><RouterProvider router={router}/></ToastProvider></RepositoryIntegrationProvider></AuthContext.Provider>);
 return {...h,view,router};
}
describe('FE-only interaction polish',()=>{
 it('shows custom delete confirmation, cancellation, and persisted delete',async()=>{
  const h=mount(<RepositoryForum/>,'/workspace/student/forum');
  try{
   const article=(await screen.findByText('Public discussion')).closest('article')!;
   fireEvent.click(within(article).getByRole('button',{name:'More post actions'}));
   expect(screen.queryByText('View discussion')).not.toBeInTheDocument();
   fireEvent.click(within(article).getByRole('button',{name:'Delete post'}));
   const d=screen.getByRole('dialog',{name:'Delete post?'});
   fireEvent.click(within(d).getByRole('button',{name:'Cancel'}));
   expect(h.persisted().forumPosts.find(p=>p.id==='fixture:post:public')?.status).toBe('published');
   fireEvent.click(within(article).getByRole('button',{name:'More post actions'}));
   fireEvent.click(within(article).getByRole('button',{name:'Delete post'}));
   fireEvent.click(within(screen.getByRole('dialog',{name:'Delete post?'})).getByRole('button',{name:'Delete post'}));
   await waitFor(()=>expect(h.persisted().forumPosts.find(p=>p.id==='fixture:post:public')?.status).toBe('deleted'));
  }finally{h.view.unmount();h.storage.dispose();}
 });
 it('copies a public link with a toast without inserting a status into the post',async()=>{
  const h=mount(<RepositoryForum/>,'/workspace/student/forum');
  const previous=Object.getOwnPropertyDescriptor(navigator,'clipboard'),writeText=vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText}});
  try{const article=(await screen.findByText('Public discussion')).closest('article')!;
   fireEvent.click(within(article).getByRole('button',{name:'More post actions'}));
   fireEvent.click(within(article).getByRole('button',{name:'Copy link'}));
   expect(await screen.findByText('Link copied')).toBeInTheDocument();
   expect(within(article).queryByText(/Link copied/)).not.toBeInTheDocument();
   expect(writeText).toHaveBeenCalledWith(expect.stringContaining('/forum/post/'));
  }finally{if(previous)Object.defineProperty(navigator,'clipboard',previous);else Reflect.deleteProperty(navigator,'clipboard');h.view.unmount();h.storage.dispose();}
 });
 it('requires an answer and confirms before writing a mock submission',async()=>{
  const original=globalThis.Request;
  class RouterRequest {url:string;method:string;signal:AbortSignal|null;headers:Headers;body:BodyInit|null;constructor(input:RequestInfo|URL,init?:RequestInit){this.url=String(input);this.method=init?.method??'GET';this.signal=init?.signal??null;this.headers=new Headers(init?.headers);this.body=init?.body??null;}}
  Object.defineProperty(globalThis,'Request',{configurable:true,writable:true,value:RouterRequest});
  const h=mount(<MockSubjectiveLibrary skill="Writing"/>,'/workspace/student/practice/writing?exercise=w2');
  try{
   const response=await screen.findByRole('textbox',{name:/Your response/});
   expect(screen.getByRole('button',{name:'Submit'})).toBeDisabled();
   expect(screen.queryByText('Visibility')).not.toBeInTheDocument();
   fireEvent.change(response,{target:{value:'My practice essay'}});
   await waitFor(()=>expect(screen.getByRole('button',{name:'Submit'})).toBeEnabled());
   fireEvent.click(screen.getByRole('button',{name:'Back'}));
   const leave=await screen.findByRole('dialog',{name:'Leave practice?'});
   fireEvent.click(within(leave).getByRole('button',{name:'Keep practising'}));
   expect(response).toHaveValue('My practice essay');
   fireEvent.click(screen.getByRole('button',{name:'Submit'}));
   const submitDialog=screen.getByRole('dialog',{name:'Submit practice?'});
   fireEvent.click(within(submitDialog).getByRole('radio',{name:/^Public/}));
   fireEvent.click(within(submitDialog).getByRole('button',{name:'Submit practice'}));
   await screen.findByRole('dialog',{name:'Technology and the Wealth Gap'});
   expect(h.persisted().forumPosts.find(p=>p.body.includes('My practice essay'))?.visibility).toBe('PUBLIC');
   expect(screen.getByText('Self-review checklist')).toBeInTheDocument();
   expect(h.router.state.location.pathname).toBe('/workspace/student/forum');
  }finally{h.view.unmount();h.storage.dispose();Object.defineProperty(globalThis,'Request',{configurable:true,writable:true,value:original});}
 });
 it('renders the split prompt, restores a local draft, and links the result to its forum diagram',async()=>{
  // jsdom AbortSignal differs from Node's fetch implementation; this router-only
  // request has no network loader, so preserve the router request fields.
  const original=globalThis.Request;
  class RouterRequest {url:string;method:string;signal:AbortSignal|null;headers:Headers;body:BodyInit|null;constructor(input:RequestInfo|URL,init?:RequestInit){this.url=String(input);this.method=init?.method??'GET';this.signal=init?.signal??null;this.headers=new Headers(init?.headers);this.body=init?.body??null;}}
  Object.defineProperty(globalThis,'Request',{configurable:true,writable:true,value:RouterRequest});
  const h=mount(<MockSubjectiveLibrary skill="Writing"/>,'/workspace/student/practice/writing?exercise=w1');
  try{
   const response=await screen.findByRole('textbox',{name:/Your response/});
   expect(screen.getByRole('separator',{name:'Resize practice panels'})).toBeInTheDocument();
   expect(screen.getByRole('img',{name:'Simplified rain-shadow desert diagram'})).toBeInTheDocument();
   fireEvent.change(response,{target:{value:'The rain-shadow process forms a desert.'}});
   fireEvent.click(screen.getByRole('button',{name:'Back'}));
   fireEvent.click(within(await screen.findByRole('dialog',{name:'Leave practice?'})).getByRole('button',{name:'Leave practice'}));
   fireEvent.click(await screen.findByRole('button',{name:'Continue'}));
   expect(await screen.findByRole('textbox',{name:/Your response/})).toHaveValue('The rain-shadow process forms a desert.');
   await waitFor(()=>expect(screen.getByRole('button',{name:'Submit'})).toBeEnabled());
   fireEvent.click(screen.getByRole('button',{name:'Submit'}));
   fireEvent.click(within(screen.getByRole('dialog',{name:'Submit practice?'})).getByRole('button',{name:'Submit practice'}));
   await screen.findByRole('dialog',{name:/Rain-shadow Desert Formation/i});
   const post=h.persisted().forumPosts.find(p=>p.body.includes('The rain-shadow process forms a desert.'))!;
   expect(post.visibility).toBe('PRIVATE');
   expect(h.router.state.location.pathname+h.router.state.location.search).toBe('/workspace/student/forum?post='+encodeURIComponent(post.id));
  }finally{h.view.unmount();h.storage.dispose();Object.defineProperty(globalThis,'Request',{configurable:true,writable:true,value:original});}
 });
 it('uses the shared collapsible catalogue and filters Writing tasks',async()=>{
  const h=mount(<MockSubjectiveLibrary skill="Writing"/>,'/workspace/student/practice/writing');
  try{
   expect(await screen.findByRole('heading',{name:'Writing Practice'})).toBeInTheDocument();
   const filters=screen.getByRole('complementary',{name:'Writing filters'});
   fireEvent.click(within(filters).getByRole('radio',{name:'Task 2'}));
   const catalogue=screen.getByRole('region',{name:'Writing library'});
    expect(within(catalogue).getAllByRole('article')).toHaveLength(1);
    expect(within(catalogue).getByRole('heading',{name:'Technology and the Wealth Gap'})).toBeInTheDocument();
    expect(within(catalogue).queryByText(/^1 activity$/)).not.toBeInTheDocument();
   expect(screen.getAllByRole('button',{name:'Start'})).toHaveLength(1);
   fireEvent.click(within(filters).getByRole('button',{name:'Collapse filters'}));
   expect(within(filters).getByRole('button',{name:'Expand filters'})).toBeInTheDocument();
  }finally{h.view.unmount();h.storage.dispose();}
 });
 it('navigates Speaking questions without pretending that unrecorded answers are complete',async()=>{
  const h=mount(<MockSubjectiveLibrary skill="Speaking"/>,'/workspace/student/practice/speaking?exercise=s1');
  try{
   await screen.findByRole('button',{name:'Record answer'});
   fireEvent.click(screen.getByRole('button',{name:'Flag for review'}));
   expect(screen.getByRole('button',{name:'Question 1, flagged'})).toBeInTheDocument();
   fireEvent.click(screen.getByRole('button',{name:'Next'}));
   expect(screen.getByRole('button',{name:'Question 2'})).toHaveAttribute('aria-current','step');
   fireEvent.click(screen.getByRole('button',{name:'Options'}));
   expect(screen.getByRole('button',{name:/Submit practice/})).toBeDisabled();
  }finally{h.view.unmount();h.storage.dispose();}
 });
});

describe('Forum-based teacher review',()=>{
 it('grades public student submissions and discussions through Forum while excluding private posts',async()=>{
  const h=repositoryHarness();
  const student=h.createAccess(()=>({userId:'fixture:student:a',role:'student'})).repositories;
  const make=(title:string,visibility:'PUBLIC'|'PRIVATE',revision:number)=>student.forum.create!({title,body:'My response',skill:'Writing',tags:['Task 2'],visibility,practice:{partId:'w2',durationSeconds:20,answers:[{questionId:'w2:0',text:'My complete response'}]}},{expectedRevision:revision,operationId:title});
  const publicPost=await make('Review my essay','PUBLIC',0);if(!publicPost.ok)throw Error(publicPost.error.message);
  const privatePost=await make('Private essay','PRIVATE',publicPost.value.revision);if(!privatePost.ok)throw Error(privatePost.error.message);
  const teacher=h.fixture.users.find(u=>u.id==='fixture:teacher:a')!;
  const v=mount(<RepositoryForum/>,'/workspace/teacher/forum',h,teacher);
  try{
   const article=(await screen.findByText('Review my essay')).closest('article')!;
   expect(screen.queryByText('Private essay')).not.toBeInTheDocument();
   const actions=article.querySelector('.bu-feed-actions')!;
   expect(within(actions as HTMLElement).getByRole('button',{name:'Grade submission'})).toBeInTheDocument();
   expect(within(actions as HTMLElement).getByRole('button',{name:/^Like /})).toBeInTheDocument();
   expect(within(actions as HTMLElement).getByRole('button',{name:/^Comments/})).toBeInTheDocument();
   expect(within(actions as HTMLElement).getByRole('button',{name:/^Share/})).toBeInTheDocument();
   const general=(await screen.findByText('Public discussion')).closest('article')!;
   expect(within(general).getByRole('button',{name:'Grade submission'})).toBeInTheDocument();
   fireEvent.click(screen.getByRole('checkbox',{name:'Needs grading'}));
   expect(screen.getByText('Public discussion')).toBeInTheDocument();
   expect(screen.queryByText('Private essay')).not.toBeInTheDocument();
   fireEvent.click(within(article).getByRole('button',{name:'Grade submission'}));
   const dialog=screen.getByRole('dialog',{name:'Grade submission'});
   expect(within(dialog).getByRole('button',{name:'Publish feedback'})).toBeDisabled();
   for(const select of within(dialog).getAllByRole('combobox'))fireEvent.change(select,{target:{value:'6.5'}});
   fireEvent.change(within(dialog).getByRole('textbox',{name:'Feedback'}),{target:{value:'Develop your main idea.'}});
   fireEvent.click(within(dialog).getByRole('button',{name:'Publish feedback'}));
   expect(h.persisted().submissions.find(s=>s.id===publicPost.value.value.submissionId)?.status).not.toBe('graded');
   fireEvent.click(within(dialog).getByRole('button',{name:'Confirm feedback'}));
   await waitFor(()=>expect(h.persisted().submissions.find(s=>s.id===publicPost.value.value.submissionId)?.status).toBe('graded'));
   expect(await screen.findByText('Feedback published')).toBeInTheDocument();
   const reviewed=await screen.findByRole('dialog',{name:'Review my essay'});
   expect(await within(reviewed).findByText('Develop your main idea.')).toBeInTheDocument();
   expect(await within(reviewed).findByRole('button',{name:'Edit grade'})).toBeInTheDocument();
   expect(within(reviewed).queryByRole('button',{name:'Grade submission'})).not.toBeInTheDocument();
   expect(h.persisted().grading.filter(g=>g.submissionId===publicPost.value.value.submissionId)).toEqual([expect.objectContaining({bandScore:6.5,feedback:'Develop your main idea.'})]);
  }finally{v.view.unmount();h.storage.dispose();}
 });
});

it('requires a report reason and Other details before persisting a report',async()=>{
 const h=repositoryHarness(),teacher=h.fixture.users.find(u=>u.role==='teacher')!;
 const mounted=mount(<RepositoryForum/>,'/workspace/teacher/forum',h,teacher);
 try{
  const article=(await screen.findByText('Public discussion')).closest('article')!;
  fireEvent.click(within(article).getByRole('button',{name:'More post actions'}));
  fireEvent.click(within(article).getByRole('button',{name:'Report post'}));
  const dialog=screen.getByRole('dialog',{name:'Report post'});
  fireEvent.click(within(dialog).getByRole('button',{name:'Submit report'}));
  expect(within(dialog).getByRole('alert')).toHaveTextContent('Select a reason');
  fireEvent.click(within(dialog).getByRole('radio',{name:'Other'}));
  fireEvent.click(within(dialog).getByRole('button',{name:'Submit report'}));
  expect(within(dialog).getByRole('alert')).toHaveTextContent('Enter the reason');
  fireEvent.change(within(dialog).getByLabelText('Explain the reason'),{target:{value:'Unrelated promotional links'}});
  fireEvent.click(within(dialog).getByRole('button',{name:'Submit report'}));
  await waitFor(()=>expect(h.persisted().forumReports.some(r=>r.reason==='Other'&&r.detail==='Unrelated promotional links')).toBe(true));
 }finally{mounted.view.unmount();h.storage.dispose();}
});

describe('V9 layout and navigation',()=>{
 it('shows only Public/Private; legacy teacher-only is private, and public grade stays within the same row in feed and detail',async()=>{
  const h=repositoryHarness(),student=h.createAccess(()=>({userId:'fixture:student:a',role:'student'})).repositories;
  const made=await student.forum.create!({title:'Public teacher review',body:'My response',skill:'Writing',tags:['Task 2'],visibility:'PUBLIC',practice:{partId:'w2',durationSeconds:20,answers:[{questionId:'w2:0',text:'My complete response'}]}},{expectedRevision:0,operationId:'public-v10'});
  if(!made.ok)throw Error(made.error.message);
  const teacher=h.fixture.users.find(u=>u.role==='teacher')!;
  const v=mount(<RepositoryForum/>,'/workspace/teacher/forum',h,teacher);
  try{
   const article=(await screen.findByText('Public teacher review')).closest('article')!;
   expect(within(article).getByText(/ · Public$/)).toBeInTheDocument();
   expect(screen.queryByText('Teacher feedback request')).not.toBeInTheDocument();
   expect(screen.queryByRole('option',{name:'Teacher only'})).not.toBeInTheDocument();
   const row=article.querySelector('.bu-feed-actions') as HTMLElement;
   expect(within(row).getByRole('button',{name:'Grade submission'})).toBeInTheDocument();
   expect(within(row).getByRole('button',{name:/Share/})).toBeInTheDocument();
   fireEvent.click(within(article).getByRole('button',{name:'Public teacher review'}));
   const dialog=await screen.findByRole('dialog',{name:'Public teacher review'});
   const modalRow=dialog.querySelector('.bu-feed-actions') as HTMLElement;
   expect(within(modalRow).getByRole('button',{name:'Grade submission'})).toBeInTheDocument();
   expect(within(modalRow).getByRole('button',{name:/Comments/})).toBeInTheDocument();
  }finally{v.view.unmount();}
  const owner=h.fixture.users.find(u=>u.id==='fixture:student:b')!;
  const own=mount(<RepositoryForum/>,'/workspace/student/forum',h,owner);
  try{const article=(await screen.findByText('Teacher feedback request')).closest('article')!;expect(within(article).getByText(/Private/)).toBeInTheDocument();expect(screen.queryByRole('option',{name:'Teacher only'})).not.toBeInTheDocument();}finally{own.view.unmount();h.storage.dispose();}
 });
 it('shows a compact grading record with an accessible edit icon and a real post link',()=>{
  const edit=vi.fn(),h=mount(<GradingHistoryView grades={[{id:'grade1',submissionId:'s1',teacherId:'fixture:teacher:a',createdAt:1234567890000,updatedAt:1234567890000,feedback:'Good overview.',bandScore:7.5,rubricScores:[7,8,7.5,7.5],submissionTitle:'My essay',submissionPostId:'p1',ownFeedbackEditable:true}]} onEdit={edit}/>,'/workspace/teacher/grading-history');
  try{
   const link=screen.getByRole('link',{name:'My essay'});
   expect(link).toHaveAttribute('href','/workspace/teacher/forum?post=p1');
   const icon=screen.getByRole('button',{name:'Edit grade'});
   expect(icon.textContent).toBe('');
   expect(icon.closest('.bu-grade-record-meta')).toContainElement(screen.getByText('Band 7.5'));
   fireEvent.click(icon);expect(edit).toHaveBeenCalledWith('grade1');
  }finally{h.view.unmount();h.storage.dispose();}
 });
 it('links a real pending applicant from the overview and opens their read-only details directly',async()=>{
  const h=repositoryHarness(),next=h.persisted(),applicant=next.users.find(u=>u.role==='teacher')!;
  applicant.status='pending';next.applications=[{id:'app-v9',ownerId:applicant.id,first:'Actual',last:'Applicant',email:'applicant@example.test',qualification:'IELTS 8.5',status:'pending',submittedAt:Date.now()}];h.external(next);
  const admin=h.fixture.users.find(u=>u.role==='admin')!;
  const v=mount(<AdminOverview/>,'/workspace/admin',h,admin);
  const path='/workspace/admin/teachers?status=pending&review='+encodeURIComponent(applicant.id);
  try{
   expect(await screen.findByRole('link',{name:'Actual Applicant'})).toHaveAttribute('href',path);
   expect(screen.getByRole('link',{name:'Review'})).toHaveAttribute('href',path);
  }finally{v.view.unmount();}
  const detail=mount(<RepositoryAccounts teachers/> ,path,h,admin);
  try{
   const dialog=await screen.findByRole('dialog',{name:'Account details'});
   expect(await within(dialog).findByText('IELTS 8.5')).toBeInTheDocument();
   for(const text of ['IELTS band','ID check','Certificate type','Contact phone','Bio','Short name','Not provided'])expect(within(dialog).queryByText(text,{exact:true})).not.toBeInTheDocument();
   expect(within(dialog).queryByRole('button',{name:'Edit profile'})).not.toBeInTheDocument();
   // An optional field is displayed when it really exists in the application.
   const saved=h.persisted();saved.revision++;const owner=saved.users.find(u=>u.id===applicant.id)!;
   owner.profile={...owner.profile,details:{IELTS:'8.5',Certificate:'CELTA',bandupContactPhone:'0900000000',bandupProfileBio:'Three years teaching', 'ID check':'irrelevant'}};
   await act(async()=>h.external(saved));
   expect(await within(dialog).findByText('CELTA')).toBeInTheDocument();
   expect(within(dialog).getByText('Teaching experience')).toBeInTheDocument();
   expect(within(dialog).queryByText('ID check')).not.toBeInTheDocument();
  }finally{detail.view.unmount();h.storage.dispose();}
 });
 it('allows Admin to warn or delete directly in Forum with a required reason and confirmation',async()=>{
  const h=repositoryHarness(),admin=h.fixture.users.find(u=>u.role==='admin')!;
  const v=mount(<RepositoryForum/>,'/workspace/admin/forum',h,admin);
  try{
   const article=(await screen.findByText('Public discussion')).closest('article')!;
   fireEvent.click(within(article).getByRole('button',{name:'More post actions'}));
   fireEvent.click(within(article).getByRole('button',{name:'Warn author'}));
   const d=screen.getByRole('dialog',{name:'Warn author?'});
   fireEvent.click(within(d).getByRole('button',{name:'Warn author'}));
   expect(within(d).getByRole('alert')).toHaveTextContent('Enter a reason');
   fireEvent.change(within(d).getByRole('textbox'),{target:{value:'Keep discussion relevant'}});
   fireEvent.click(within(d).getByRole('button',{name:'Warn author'}));
   await waitFor(()=>expect(h.persisted().forumPosts.find(p=>p.id==='fixture:post:public')?.moderation?.action).toBe('warn'));
   await waitFor(()=>expect(screen.queryByRole('dialog',{name:'Warn author?'})).not.toBeInTheDocument());
   const refreshed=screen.getByText('Public discussion').closest('article')!;
   fireEvent.click(within(refreshed).getByRole('button',{name:'More post actions'}));
   fireEvent.click(within(refreshed).getByRole('button',{name:'Delete post'}));
   const del=screen.getByRole('dialog',{name:'Delete post?'});
   fireEvent.change(within(del).getByRole('textbox'),{target:{value:'Repeated violation'}});
   fireEvent.click(within(del).getByRole('button',{name:'Delete post'}));
   await waitFor(()=>expect(h.persisted().forumPosts.find(p=>p.id==='fixture:post:public')?.status).toBe('deleted'));
   expect(h.persisted().notifications.filter(n=>n.content.includes('Keep discussion relevant')||n.content.includes('Repeated violation')).map(n=>n.recipientId)).toEqual(['fixture:student:a','fixture:student:a']);
  }finally{v.view.unmount();h.storage.dispose();}
 });
 it('opens the reported content while suppressing nonpublic report details, then confirms hiding public content',async()=>{
  const h=repositoryHarness(),next=h.persisted(),admin=h.fixture.users.find(u=>u.role==='admin')!;
  next.forumReports=[{id:'r-public',postId:'fixture:post:public',reporterId:'fixture:teacher:a',reason:'Other',detail:'Reported promotional content',status:'open',createdAt:Date.now()},{id:'r-private',postId:'fixture:post:teacher',reporterId:'fixture:teacher:a',reason:'Other',detail:'Private reason',status:'open',createdAt:Date.now()}];h.external(next);
  const v=mount(<ModerationPage/>,'/workspace/admin/moderation',h,admin);
  try{
   fireEvent.click(await screen.findByRole('button',{name:'Public discussion'}));
   const dialog=await screen.findByRole('dialog',{name:'Reported discussion'});
   expect(within(dialog).getByText('Public synthetic discussion.')).toBeInTheDocument();
   expect(within(dialog).getByRole('link',{name:'Open in Forum'})).toHaveAttribute('href','/workspace/admin/forum?post=fixture%3Apost%3Apublic');
   expect(screen.queryByText('Private reason')).not.toBeInTheDocument();
   expect(screen.queryByText('Teacher-visible synthetic content.')).not.toBeInTheDocument();
   fireEvent.click(within(dialog).getByRole('button',{name:'Close'}));
   expect(screen.getByRole('columnheader',{name:'Action'})).toBeInTheDocument();
   const actionRow=screen.getByRole('button',{name:'Hide post'}).closest('.bu-moderation-actions')!;
   expect(within(actionRow as HTMLElement).getByRole('button',{name:'Dismiss'})).toBeInTheDocument();
   fireEvent.click(screen.getByRole('button',{name:'Hide post'}));
   const confirmation=screen.getByRole('dialog',{name:'Hide post?'});
   fireEvent.click(within(confirmation).getByRole('button',{name:'Hide post'}));
   await waitFor(()=>expect(h.persisted().forumPosts.find(p=>p.id==='fixture:post:public')?.status).toBe('hidden'));
   expect(await screen.findByText('Moderation action saved.')).toBeInTheDocument();
   fireEvent.click(screen.getByRole('button',{name:/Archived posts/}));
   fireEvent.click(await screen.findByRole('button',{name:'Public discussion'}));
   const archived=await screen.findByRole('dialog',{name:'Archived discussion'});
   expect(within(archived).getByText('Public synthetic discussion.')).toBeInTheDocument();
   expect(within(archived).getByText(/Expires /)).toBeInTheDocument();
   fireEvent.click(within(archived).getByRole('button',{name:'Close'}));
  }finally{v.view.unmount();h.storage.dispose();}
 });
});
