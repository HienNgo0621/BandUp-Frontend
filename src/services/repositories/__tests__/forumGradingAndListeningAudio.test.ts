import {describe,it,expect} from 'vitest';
import {createMockRepositoryAccess} from '../revisionAccess';
import {createRepositoryFixture} from '../mockFixtures';
import {repositoryHarness} from '../../../test/repositoryHarness';
import type {Principal} from '../../domain/contracts';
import {newTest} from '../../domain/questionAuthoring';
import {fullListeningAudio,setFullListeningAudio} from '../../domain/fullListeningAudio';
import {validatePartPractice} from '../../domain/partPractice';
const input={bandScore:6.5,rubricScores:[6,6.5,7,6.5],feedback:'Improve cohesion.'};
function setup(){const h=repositoryHarness(createRepositoryFixture());let principal:Principal|null={userId:'fixture:student:a',role:'student'};const r=createMockRepositoryAccess({storage:h.storage,resolvePrincipal:()=>principal,enableMutationWorkflows:true}).repositories;return {h,r,as:(p:Principal|null)=>{principal=p;}};}
describe('Public forum assessment',()=>{
 it('grades a student discussion without an exercise, edits the same grade, and returns its actual post link',async()=>{
  const {h,r,as}=setup();const created=await r.forum.create!({title:'Essay for review',body:'My response to the question.',skill:'Writing',tags:[],visibility:'PUBLIC'},{expectedRevision:0,operationId:'dec19-create'});if(!created.ok)throw Error(created.error.message);
  const post=created.value.value;as({userId:'fixture:teacher:a',role:'teacher'});
  expect(await r.forum.list()).toMatchObject({ok:true,value:expect.arrayContaining([expect.objectContaining({id:post.id,reviewable:true})])});
  expect(await r.forum.get(post.id)).toMatchObject({ok:true,value:{reviewable:true}});
  const grade=await r.grading.gradePractice!(post.id,input,{expectedRevision:created.value.revision,operationId:'dec19-grade'});if(!grade.ok)throw Error(grade.error.message);
  expect(await r.forum.get(post.id)).toMatchObject({ok:true,value:{graded:true,gradeEditable:true}});
  expect(await r.forum.list()).toMatchObject({ok:true,value:expect.arrayContaining([expect.objectContaining({id:post.id,graded:true,gradeEditable:true})])});
  expect(await r.grading.mine()).toMatchObject({ok:true,value:expect.arrayContaining([expect.objectContaining({id:grade.value.value.id,submissionPostId:post.id})])});
  as({userId:'fixture:teacher:b',role:'teacher'});expect((await r.grading.gradePractice!(post.id,{...input,editExisting:true},{expectedRevision:grade.value.revision,operationId:'dec19-denied'})).ok).toBe(false);
  as({userId:'fixture:teacher:a',role:'teacher'});const edit=await r.grading.gradePractice!(post.id,{...input,bandScore:7,editExisting:true},{expectedRevision:grade.value.revision,operationId:'dec19-edit'});if(!edit.ok)throw Error(edit.error.message);
  expect(edit.value.value.id).toBe(grade.value.value.id);expect(h.persisted().grading.filter(g=>g.submissionId===grade.value.value.submissionId)).toHaveLength(1);
  expect(h.persisted().submissions.find(s=>s.id===grade.value.value.submissionId)?.content).toBeUndefined();
  as({userId:'fixture:student:a',role:'student'});const privatePost=await r.forum.manageOwn!(post.id,{kind:'visibility',visibility:'PRIVATE'},{expectedRevision:edit.value.revision,operationId:'dec19-private'});expect(privatePost.ok).toBe(true);
  as({userId:'fixture:teacher:a',role:'teacher'});expect((await r.forum.get(post.id)).ok).toBe(false);
  expect(await r.grading.mine()).toMatchObject({ok:true,value:expect.arrayContaining([expect.objectContaining({id:grade.value.value.id,ownFeedbackEditable:true})])});
 });
 it('asks for an assessment skill for Other rather than silently assigning a rubric',async()=>{
  const {r,as}=setup();const result=await r.forum.create!({title:'Review request',body:'A response for feedback.',skill:'Other',tags:[],visibility:'PUBLIC'},{expectedRevision:0,operationId:'dec19-other-create'});if(!result.ok)throw Error(result.error.message);
  as({userId:'fixture:teacher:a',role:'teacher'});const id=result.value.value.id;expect(await r.forum.get(id)).toMatchObject({ok:true,value:{reviewable:true}});
  expect((await r.grading.gradePractice!(id,input,{expectedRevision:result.value.revision,operationId:'dec19-other-no-skill'})).ok).toBe(false);
  const g=await r.grading.gradePractice!(id,{...input,assessmentSkill:'Speaking'},{expectedRevision:result.value.revision,operationId:'dec19-other-grade'});expect(g.ok).toBe(true);
  expect(await r.forum.get(id)).toMatchObject({ok:true,value:{assessmentSkill:'Speaking',gradeEditable:true}});
 });
 it('does not grade a private student post or a teacher post',async()=>{
  const {r,as}=setup();const result=await r.forum.create!({title:'Private essay',body:'Private response.',skill:'Writing',tags:[],visibility:'PRIVATE'},{expectedRevision:0,operationId:'dec19-private-create'});if(!result.ok)throw Error(result.error.message);
  as({userId:'fixture:teacher:a',role:'teacher'});expect((await r.grading.gradePractice!(result.value.value.id,input,{expectedRevision:result.value.revision,operationId:'dec19-private-denied'})).ok).toBe(false);
  const own=await r.forum.create!({title:'Teacher advice',body:'Advice.',skill:'Writing',tags:[],visibility:'PUBLIC'},{expectedRevision:result.value.revision,operationId:'dec19-teacher-post'});if(!own.ok)throw Error(own.error.message);
  expect((await r.grading.gradePractice!(own.value.value.id,input,{expectedRevision:own.value.revision,operationId:'dec19-teacher-denied'})).ok).toBe(false);
 });
});
describe('Single Listening recording',()=>{
 it('shares the reference without changing section IDs and requires ranges for shared playback',()=>{
  const initial=newTest('LISTENING');const shared=setFullListeningAudio(initial,'bandup-media:full');
  expect(shared.sections.map(s=>s.id)).toEqual(initial.sections.map(s=>s.id));expect(new Set(shared.sections.map(s=>s.media_url)).size).toBe(1);expect(validatePartPractice(shared)).toBeTruthy();
  const ready={...shared,partPractice:{enabled:true,audioRanges:shared.sections.map((s,i)=>({partId:s.id,start:i*60,end:(i+1)*60}))}};
  expect(validatePartPractice(ready)).toBeUndefined();expect(setFullListeningAudio(ready,'bandup-media:full').partPractice).toEqual(ready.partPractice);expect(setFullListeningAudio(ready,'bandup-media:new').partPractice).toEqual({enabled:true});
 });
 it('detects legacy independent recordings and leaves originals unchanged',()=>{
  const initial=newTest('LISTENING');initial.sections[0].media_url='bandup-media:a';initial.sections[1].media_url='bandup-media:b';expect(fullListeningAudio(initial).conflict).toBe(true);const replaced=setFullListeningAudio(initial,'bandup-media:full');expect(fullListeningAudio(replaced)).toEqual({reference:'bandup-media:full',conflict:false});expect(initial.sections[1].media_url).toBe('bandup-media:b');
 });
});
