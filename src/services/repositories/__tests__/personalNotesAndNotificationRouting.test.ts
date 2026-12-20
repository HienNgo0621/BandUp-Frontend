import {describe,it,expect} from 'vitest';
import {repositoryHarness} from '../../../test/repositoryHarness';
import {createRepositoryFixture} from '../mockFixtures';
import {createMockRepositoryAccess} from '../revisionAccess';
import type {Principal} from '../../domain/contracts';
import {notificationTarget} from '../../domain/notificationTarget';
describe('Personal notes and notification routing',()=>{
 it('creates, edits and deletes a personal note with original source; denies cross-account references and mutations',async()=>{
  const h=repositoryHarness(createRepositoryFixture());let p:Principal={userId:'fixture:student:a',role:'student'};
  const {repositories:r}=createMockRepositoryAccess({storage:h.storage,resolvePrincipal:()=>p,enableMutationWorkflows:true});
  try{
   const note={type:'Vocabulary' as const,heading:'Mitigate',meaning:'Reduce severity',reference:{kind:'Reading' as const,title:'Original passage',quote:'We can mitigate the risk.',token:'fixture:attempt:a'}};
   const bad=await r.learning.manageNote!({kind:'create',note:{...note,reference:{...note.reference,token:'fixture:attempt:b'}}},{expectedRevision:0,operationId:'other-source'});expect(bad.ok).toBe(false);
   const created=await r.learning.manageNote!({kind:'create',note},{expectedRevision:0,operationId:'note-create'});if(!created.ok)throw Error(created.error.message);
   const id=created.value.value.id;expect(created.value.value.reference).toEqual(note.reference);
   p={userId:'fixture:student:b',role:'student'};const other=await r.learning.notes();expect(other.ok&&other.value.some(x=>x.id===id)).toBe(false);
   expect((await r.learning.manageNote!({kind:'delete',id},{expectedRevision:created.value.revision,operationId:'note-cross-delete'})).ok).toBe(false);
   p={userId:'fixture:student:a',role:'student'};
   const changed=await r.learning.manageNote!({kind:'edit',id,note:{type:'Vocabulary',heading:'Mitigation',meaning:'Reduction'}},{expectedRevision:created.value.revision,operationId:'note-edit'});if(!changed.ok)throw Error(changed.error.message);
   expect(changed.value.value).toMatchObject({heading:'Mitigation',reference:note.reference});
   expect((await r.learning.manageNote!({kind:'delete',id},{expectedRevision:changed.value.revision,operationId:'note-delete'})).ok).toBe(true);
   expect(h.persisted().notes.some(x=>x.id===id)).toBe(false);
  }finally{h.storage.dispose();}
 });
 it('opens exact same-role forum route and rejects external/cross-role targets',()=>{
  expect(notificationTarget('student','/workspace/student/forum?post=post%3A1')).toBe('/workspace/student/forum?post=post%3A1');
  expect(notificationTarget('student','forum-post','post:2')).toBe('/workspace/student/forum?post=post%3A2');
  expect(notificationTarget('student','/workspace/teacher/forum?post=1')).toBeNull();
  expect(notificationTarget('student','https://example.test')).toBeNull();
 });
});
