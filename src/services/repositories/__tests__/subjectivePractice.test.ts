import {describe,it,expect,vi} from 'vitest';
import * as media from '../../domain/questionMedia';
import {createMockRepositoryAccess} from '../revisionAccess';
import {createRepositoryFixture} from '../mockFixtures';
import {repositoryHarness} from '../../../test/repositoryHarness';
import type {Principal,ForumCreateInput} from '../../domain/contracts';
function setup(){const h=repositoryHarness(createRepositoryFixture());let principal:Principal|null={userId:'fixture:student:a',role:'student'};const a=createMockRepositoryAccess({storage:h.storage,resolvePrincipal:()=>principal,enableMutationWorkflows:true});return {h,r:a.repositories,switchTo:(p:Principal|null)=>{principal=p;}};}
const input:ForumCreateInput={title:'Writing practice',body:'Practice submission',skill:'Writing',tags:['Task 2'],visibility:'ONLY_ME',practice:{partId:'w2',durationSeconds:15,answers:[{questionId:'w2:0',text:'My complete response'}]}};
describe('Local subjective practice',()=>{
 it('projects independent prompts, never sample answers',async()=>{const {r}=setup();const result=await r.content.subjectiveParts!('Speaking');expect(result.ok).toBe(true);if(result.ok){expect(result.value.find(p=>p.id==='s1')?.questions).toHaveLength(3);expect(JSON.stringify(result.value)).not.toContain('sampleAnswer');}});
 it('atomically creates private linked submission, forum post and history',async()=>{const {h,r,switchTo}=setup();const count=h.persisted().submissions.length;const result=await r.forum.create!(input,{expectedRevision:0,operationId:'practice-submit'});expect(result.ok).toBe(true);if(!result.ok)throw Error(result.error.message);const post=result.value.value;expect(h.persisted().submissions).toHaveLength(count+1);expect(h.persisted().submissions.find(s=>s.id===post.submissionId)).toMatchObject({studentId:'fixture:student:a',relatedForumPostId:post.id,visibility:'ONLY_ME',durationSeconds:15});expect(post.body).toContain('My complete response');expect(h.persisted().practiceHistory[0]).toMatchObject({skill:'Writing',durationSeconds:15});switchTo({userId:'fixture:teacher:a',role:'teacher'});expect((await r.forum.get(post.id)).ok).toBe(false);switchTo(null);expect((await r.forum.get(post.id)).ok).toBe(false);});
 it('rejects incomplete practice and stale revisions without partial writes',async()=>{const {h,r}=setup();const count=h.persisted().submissions.length;expect((await r.forum.create!({...input,practice:{...input.practice!,answers:[]}},{expectedRevision:0,operationId:'incomplete'})).ok).toBe(false);expect(h.persisted().submissions).toHaveLength(count);expect((await r.forum.create!(input,{expectedRevision:99,operationId:'stale'})).ok).toBe(false);expect(h.persisted().submissions).toHaveLength(count);});
 it('edits answers, changes visibility and soft-deletes linked records only as owner',async()=>{
  const {h,r,switchTo}=setup();
  const created=await r.forum.create!(input,{expectedRevision:0,operationId:'create-manage'});if(!created.ok)throw Error(created.error.message);
  const post=created.value.value,rev=created.value.revision;
  switchTo({userId:'fixture:teacher:a',role:'teacher'});
  expect((await r.forum.managePractice!(post.id,{kind:'delete'},{expectedRevision:rev,operationId:'teacher-delete'})).ok).toBe(false);
  switchTo({userId:'fixture:student:a',role:'student'});
  expect((await r.forum.get(post.id)).ok).toBe(true);
  const changed=await r.forum.managePractice!(post.id,{kind:'edit',answers:[{questionId:'w2:0',text:'Updated response'}]},{expectedRevision:rev,operationId:'edit-answer'});if(!changed.ok)throw Error(changed.error.message);
  expect(changed.value.value.body).toContain('Updated response');
  expect(h.persisted().submissions.find(s=>s.id===post.submissionId)?.content).toContain('Updated response');
  const visible=await r.forum.managePractice!(post.id,{kind:'visibility',visibility:'PUBLIC'},{expectedRevision:changed.value.revision,operationId:'visible'});if(!visible.ok)throw Error(visible.error.message);
  switchTo(null);expect((await r.forum.get(post.id)).ok).toBe(true);
  switchTo({userId:'fixture:student:a',role:'student'});
  expect((await r.forum.managePractice!(post.id,{kind:'delete'},{expectedRevision:rev,operationId:'stale-delete'})).ok).toBe(false);
  const history=h.persisted().practiceHistory;
  expect((await r.forum.managePractice!(post.id,{kind:'delete'},{expectedRevision:visible.value.revision,operationId:'delete'})).ok).toBe(true);
  expect(h.persisted().forumPosts.find(p=>p.id===post.id)?.status).toBe('deleted');
  expect(h.persisted().submissions.find(s=>s.id===post.submissionId)?.status).toBe('deleted');
  expect(h.persisted().practiceHistory).toEqual(history);
  h.storage.dispose();
 });
});

describe('Local practice review workflow',()=>{
 it('copies the Writing diagram into a submission, allows teacher review and exposes feedback only to its owner and reviewer',async()=>{
  const {h,r,switchTo}=setup();
  const created=await r.forum.create!({...input,title:'Diagram',tags:['Task 1'],visibility:'PUBLIC',practice:{partId:'w1',durationSeconds:35,answers:[{questionId:'w1:0',text:'Diagram description'}]}},{expectedRevision:0,operationId:'diagram'});
  if(!created.ok)throw Error(created.error.message);
  const post=created.value.value,revision=created.value.revision;
  expect(post.practiceReview).toMatchObject({part:'Task 1',sampleDiagram:true,answers:[{text:'Diagram description'}]});
  switchTo({userId:'fixture:teacher:a',role:'teacher'});
  const teacher=await r.forum.get(post.id);expect(teacher.ok&&teacher.value.reviewable).toBe(true);
  const grade=await r.grading.gradePractice!(post.id,{bandScore:6.5,rubricScores:[6,6.5,7,6.5],feedback:'Improve the overview.'},{expectedRevision:revision,operationId:'grade'});
  if(!grade.ok)throw Error(grade.error.message);
  expect(h.persisted().submissions.find(s=>s.id===post.submissionId)?.status).toBe('graded');
  expect(h.persisted().practiceHistory.find(s=>s.submissionId===post.submissionId)?.score).toBe(6.5);
  expect((await r.grading.gradePractice!(post.id,{bandScore:8,rubricScores:[8,8,8,8],feedback:'Duplicate'},{expectedRevision:grade.value.revision,operationId:'repeat'})).ok).toBe(false);
  switchTo({userId:'fixture:student:b',role:'student'});const other=await r.forum.get(post.id);expect(other.ok&&other.value.practiceGrade).toBeUndefined();
  switchTo({userId:'fixture:student:a',role:'student'});const owner=await r.forum.get(post.id);expect(owner.ok&&owner.value.practiceGrade?.feedback).toBe('Improve the overview.');
  const history=await r.learning.history();expect(history.ok&&history.value.find(a=>a.submissionId===post.submissionId)?.submissionPostId).toBe(post.id);
  h.storage.dispose();
 });
 it('keeps only-me submissions outside the grading queue and rejects unapproved grade changes',async()=>{
  const {h,r,switchTo}=setup();
  const created=await r.forum.create!(input,{expectedRevision:0,operationId:'private-grade'});if(!created.ok)throw Error(created.error.message);
  const post=created.value.value;switchTo({userId:'fixture:teacher:a',role:'teacher'});
  const visible=await r.forum.list();expect(visible.ok&&visible.value.some(p=>p.id===post.id)).toBe(false);
  expect((await r.grading.gradePractice!(post.id,{bandScore:6.5,rubricScores:[6,6,6,6],feedback:'No access'},{expectedRevision:created.value.revision,operationId:'private'})).ok).toBe(false);
  h.storage.dispose();
 });
});

describe('Forum image attachments',()=>{
 it('verifies images, preserves attachments on edit and denies unauthorized visibility',async()=>{
  const {h,r,switchTo}=setup();
  const ref='bandup-media:diagram-file';
  const get=vi.spyOn(media,'getLocalMedia').mockImplementation(async r=>r===ref?{id:'diagram-file',name:'diagram.png',mime:'image/png',bytes:new Blob(['image'],{type:'image/png'}),duration:null}:null);
  try{
   const data:ForumCreateInput={title:'Diagram question',body:'Please review this image.',skill:'Other',tags:[],visibility:'ONLY_ME',imageRefs:[ref]};
   expect((await r.forum.create!({...data,imageRefs:['bandup-media:missing']},{expectedRevision:0,operationId:'missing-image'})).ok).toBe(false);
   const created=await r.forum.create!(data,{expectedRevision:0,operationId:'valid-image'});if(!created.ok)throw Error(created.error.message);
   expect(created.value.value.imageRefs).toEqual([ref]);
   switchTo({userId:'fixture:student:b',role:'student'});expect((await r.forum.get(created.value.value.id)).ok).toBe(false);
   switchTo({userId:'fixture:student:a',role:'student'});
   const edited=await r.forum.manageOwn!(created.value.value.id,{kind:'edit',title:'Updated',body:'Updated discussion',tags:[],imageRefs:[ref]},{expectedRevision:created.value.revision,operationId:'edit-image'});
   expect(edited.ok&&edited.value.value.imageRefs).toEqual([ref]);
  }finally{get.mockRestore();h.storage.dispose();}
 });
});
