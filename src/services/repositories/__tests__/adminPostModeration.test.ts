import {describe,it,expect} from 'vitest';
import {createMockRepositoryAccess} from '../revisionAccess';
import {createRepositoryFixture} from '../mockFixtures';
import {repositoryHarness} from '../../../test/repositoryHarness';
import type {Principal} from '../../domain/contracts';
const day=86_400_000;
const postId='fixture:post:public';
const author='fixture:student:a';
const setup=(fixture=createRepositoryFixture())=>{
 const h=repositoryHarness(fixture);
 let principal:Principal|null={userId:'fixture:admin',role:'admin'};
 const r=createMockRepositoryAccess({storage:h.storage,resolvePrincipal:()=>principal,enableMutationWorkflows:true}).repositories;
 return {h,r,switchTo:(p:Principal|null)=>{principal=p;}};
};
const write=(expectedRevision:number,operationId:string)=>({expectedRevision,operationId});
describe('V10 admin post moderation',()=>{
 it('validates reason and role, keeps warnings visible, sends one author-only notification, resolves reports atomically',async()=>{
  const {h,r,switchTo}=setup();
  switchTo({userId:'fixture:teacher:a',role:'teacher'});
  expect((await r.forum.moderatePost!(postId,{action:'warn',reason:'Spam'},write(0,'forbidden'))).ok).toBe(false);
  expect((await r.forum.moderationArchive!()).ok).toBe(false);
  expect((await r.forum.interact!(postId,{kind:'report',reason:'Spam or advertising'},write(0,'report'))).ok).toBe(true);
  switchTo({userId:'fixture:admin',role:'admin'});
  const before=h.persisted(),count=before.notifications.length;
  expect((await r.forum.moderatePost!(postId,{action:'warn',reason:'  '},write(1,'blank'))).ok).toBe(false);
  expect((await r.forum.moderatePost!(postId,{action:'warn',reason:'Remove advertising'},write(1,'warn'))).ok).toBe(true);
  let after=h.persisted();
  expect(after.forumPosts.find(p=>p.id===postId)).toMatchObject({status:'published',moderation:{action:'warn',reason:'Remove advertising'}});
  expect(after.forumReports[0].status).toBe('resolved');
  expect(after.notifications.slice(count)).toEqual([expect.objectContaining({recipientId:author,content:expect.stringContaining('Remove advertising'),relatedEntityId:postId})]);
  expect((await r.forum.moderatePost!(postId,{action:'warn',reason:'Stale'},write(1,'stale'))).ok).toBe(false);
  after=h.persisted();expect(after.notifications.length).toBe(count+1);
  switchTo(null);expect((await r.forum.get(postId)).ok).toBe(true);
  h.storage.dispose();
 });
 it('hides and deletes, archives content for 30 days and preserves linked records',async()=>{
  const {h,r,switchTo}=setup();
  const before=h.persisted();
  expect((await r.forum.moderatePost!(postId,{action:'hide',reason:'Off-topic'},write(0,'hide'))).ok).toBe(true);
  const arc=await r.forum.moderationArchive!();
  expect(arc.ok).toBe(true);
  if(!arc.ok)throw Error('archive missing');
  expect(arc.value).toHaveLength(1);
  const entry=arc.value[0];expect(entry).toMatchObject({postId,status:'hidden',reason:'Off-topic',body:'Public synthetic discussion.'});
  expect(entry.expiresAt-entry.removedAt).toBe(30*day);
  for(const p of [null,{userId:author,role:'student'} as Principal,{userId:'fixture:teacher:a',role:'teacher'} as Principal,{userId:'fixture:admin',role:'admin'} as Principal]){
   switchTo(p);expect((await r.forum.get(postId)).ok).toBe(false);
   if(p?.role!=='admin')expect((await r.forum.moderationArchive!()).ok).toBe(false);
  }
  expect((await r.forum.moderatePost!(postId,{action:'delete',reason:'Repeated violation'},write(1,'delete'))).ok).toBe(true);
  const deleted=await r.forum.moderationArchive!();expect(deleted.ok&&deleted.value[0]).toMatchObject({postId,status:'deleted',reason:'Repeated violation'});
  const after=h.persisted();expect(after.submissions).toEqual(before.submissions);expect(after.grading).toEqual(before.grading);expect(after.attempts).toEqual(before.attempts);
  expect(after.notifications.slice(before.notifications.length).map(n=>[n.recipientId,n.relatedRoute])).toEqual([[author,undefined],[author,undefined]]);
  h.storage.dispose();
 });
 it('excludes expired and legacy-private archives without widening access',async()=>{
  const f=createRepositoryFixture();const now=Date.now();
  f.forumPosts[0]={...f.forumPosts[0],status:'deleted',updatedAt:now-30*day};
  f.forumPosts[1]={...f.forumPosts[1],status:'hidden',updatedAt:now-1};
  f.forumPosts[2]={...f.forumPosts[2],status:'hidden',updatedAt:now-1};
  const {h,r}=setup(f);
  const arc=await r.forum.moderationArchive!();expect(arc.ok&&arc.value).toEqual([]);
  expect((await r.forum.moderatePost!(f.forumPosts[1].id,{action:'delete',reason:'No'},write(0,'legacy'))).ok).toBe(false);
  h.storage.dispose();
 });
});
