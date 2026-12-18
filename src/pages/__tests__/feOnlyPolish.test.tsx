import {render,screen,fireEvent,waitFor,within} from '@testing-library/react';
import {createMemoryRouter,RouterProvider} from 'react-router-dom';
import {describe,it,expect,vi} from 'vitest';
import {AuthContext} from '../../contexts/AuthContext';
import {RepositoryIntegrationProvider} from '../../contexts/RepositoryIntegrationContext';
import {ToastProvider} from '../../components/ui/Toast';
import {repositoryHarness} from '../../test/repositoryHarness';
import {RepositoryForum} from '../RepositoryForum';
import {MockSubjectiveLibrary} from '../MockSubjectivePractice';
import type {ReactNode} from 'react';
function mount(element:ReactNode,path:string){
 const h=repositoryHarness();const user=h.fixture.users[0];
 const router=createMemoryRouter([{path:'*',element}],{initialEntries:[path]});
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
  const h=mount(<MockSubjectiveLibrary skill="Writing"/>,'/workspace/student/practice/writing?exercise=w2');
  try{
   const response=await screen.findByRole('textbox',{name:/Your response/});
   expect(screen.getByRole('button',{name:'Submit'})).toBeDisabled();
   fireEvent.change(response,{target:{value:'My practice essay'}});
   await waitFor(()=>expect(screen.getByRole('button',{name:'Submit'})).toBeEnabled());
   fireEvent.click(screen.getByRole('button',{name:'Back'}));
   const leave=await screen.findByRole('dialog',{name:'Leave practice?'});
   fireEvent.click(within(leave).getByRole('button',{name:'Keep practising'}));
   expect(response).toHaveValue('My practice essay');
   fireEvent.click(screen.getByRole('button',{name:'Submit'}));
   fireEvent.click(within(screen.getByRole('dialog',{name:'Submit practice?'})).getByRole('button',{name:'Submit practice'}));
   expect(await screen.findByRole('heading',{name:'Practice submitted'})).toBeInTheDocument();
   expect(h.persisted().forumPosts.some(p=>p.body.includes('My practice essay'))).toBe(true);
  }finally{h.view.unmount();h.storage.dispose();}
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
   expect(await screen.findByRole('heading',{name:'Practice submitted'})).toBeInTheDocument();
   const post=h.persisted().forumPosts.find(p=>p.body.includes('The rain-shadow process forms a desert.'))!;
   expect(screen.getByRole('link',{name:'View submission'})).toHaveAttribute('href','/workspace/student/forum?post='+encodeURIComponent(post.id));
  }finally{h.view.unmount();h.storage.dispose();Object.defineProperty(globalThis,'Request',{configurable:true,writable:true,value:original});}
 });
 it('uses the shared collapsible catalogue and filters Writing tasks',async()=>{
  const h=mount(<MockSubjectiveLibrary skill="Writing"/>,'/workspace/student/practice/writing');
  try{
   expect(await screen.findByRole('heading',{name:'Writing Practice'})).toBeInTheDocument();
   const filters=screen.getByRole('complementary',{name:'Writing filters'});
   fireEvent.click(within(filters).getByRole('radio',{name:'Task 2'}));
   expect(screen.getByRole('status')).toHaveTextContent('1 activity');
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
   expect(screen.getByRole('button',{name:'Submit'})).toBeDisabled();
  }finally{h.view.unmount();h.storage.dispose();}
 });
});
