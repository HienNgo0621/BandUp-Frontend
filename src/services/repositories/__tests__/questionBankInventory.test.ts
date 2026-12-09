import { describe, expect, it } from 'vitest';
import { createMockRepositoryAccess } from '../revisionAccess';
import { createRepositoryFixture } from '../mockFixtures';
import { repositoryHarness } from '../../../test/repositoryHarness';
import type { Principal } from '../../domain/contracts';

describe('Admin question bank read-only inventory',()=>{
 it('returns all statuses only to an Admin, not prompts, answer keys or private extensions',async()=>{
  const f=createRepositoryFixture();const source=f.questionBank[0];if(!source)throw new Error('Missing fixture');
  f.attempts=[];
  f.questionBank=[{...source,id:'inventory-published',status:'Published'},{id:'inventory-draft',title:'Draft inventory',skill:'Reading',status:'Draft'},{id:'inventory-archived',title:'Archived inventory',skill:'Reading',status:'Archived'}];
  const h=repositoryHarness(f);let p:Principal|null={userId:'fixture:admin',role:'admin'};
  const access=createMockRepositoryAccess({storage:h.storage,resolvePrincipal:()=>p,enableAttemptWorkflows:true});
  const managed=()=>access.reads.content.managed!();const result=await managed();expect(result).toMatchObject({ok:true,value:{data:[{id:'inventory-published'},{id:'inventory-draft'},{id:'inventory-archived'}]}});
  expect(JSON.stringify(result)).not.toMatch(/answerKey|acceptedAnswers|explanation|"sections"/);
  p={userId:'fixture:student:a',role:'student'};expect(await managed()).toMatchObject({ok:false,error:{code:'forbidden'}});
  p={userId:'fixture:teacher:a',role:'teacher'};expect(await managed()).toMatchObject({ok:false,error:{code:'forbidden'}});
  p=null;expect(await managed()).toMatchObject({ok:false,error:{code:'unauthenticated'}});
  expect(await access.repositories.content.published()).toMatchObject({ok:true,value:[{id:'inventory-published'}]});expect(h.memory.writes).toBe(0);
 });
});
