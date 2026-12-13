import {describe,it,expect} from 'vitest';
import {createMockRepositoryAccess} from '../revisionAccess';
import {createRepositoryFixture} from '../mockFixtures';
import {repositoryHarness} from '../../../test/repositoryHarness';
import type {Principal,ForumCreateInput} from '../../domain/contracts';
const input:ForumCreateInput={title:'Practice advice',body:'Use a clear topic sentence.',skill:'Writing',tags:['practice'],visibility:'PUBLIC'};
function setup(){const h=repositoryHarness(createRepositoryFixture());let principal:Principal|null={userId:'fixture:teacher:a',role:'teacher'};const a=createMockRepositoryAccess({storage:h.storage,resolvePrincipal:()=>principal,enableMutationWorkflows:true});return {h,r:a.repositories.forum,switchTo:(p:Principal|null)=>{principal=p;}};}
describe('Repository forum composer',()=>{
 it('creates a durable teacher post without creating a submission',async()=>{const {h,r,switchTo}=setup();const count=h.persisted().submissions.length;const result=await r.create!(input,{expectedRevision:0,operationId:'teacher-post'});expect(result.ok).toBe(true);if(!result.ok)throw Error(result.error.message);expect(result.value.value).toMatchObject({ownerId:'fixture:teacher:a',authorId:'fixture:teacher:a',status:'published'});expect(h.persisted().submissions).toHaveLength(count);switchTo(null);expect(await r.get(result.value.value.id)).toMatchObject({ok:true,value:{title:input.title}});});
 it('preserves ONLY_ME visibility even against admin',async()=>{const {r,switchTo}=setup();const result=await r.create!({...input,visibility:'ONLY_ME'},{expectedRevision:0,operationId:'private-teacher'});if(!result.ok)throw Error(result.error.message);switchTo({userId:'fixture:admin',role:'admin'});expect(await r.get(result.value.value.id)).toMatchObject({ok:false,error:{code:'not-found'}});});
 it('rejects guest, admin and empty posts',async()=>{const {r,switchTo}=setup();const opts={expectedRevision:0,operationId:'blocked-post'};expect((await r.create!({...input,title:' '},opts)).ok).toBe(false);switchTo({userId:'fixture:admin',role:'admin'});expect((await r.create!(input,opts)).ok).toBe(false);switchTo(null);expect((await r.create!(input,opts)).ok).toBe(false);});
 it('rejects stale revisions without duplicating posts',async()=>{const {h,r}=setup();const opts={expectedRevision:0,operationId:'first-post'};expect((await r.create!(input,opts)).ok).toBe(true);const size=h.persisted().forumPosts.length;expect((await r.create!(input,{...opts,operationId:'stale-post'})).ok).toBe(false);expect(h.persisted().forumPosts).toHaveLength(size);});
});
