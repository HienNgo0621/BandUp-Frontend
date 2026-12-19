import {describe,it,expect} from 'vitest';
import {repositoryHarness} from '../../../test/repositoryHarness';
import {createRepositoryFixture} from '../mockFixtures';
import type {Principal,ManagedProfileInput} from '../../domain/contracts';

describe('Admin managed profiles',()=>{
 it('projects a linked teacher application without exposing evidence tokens and forbids editing by Admin',async()=>{
  const f=createRepositoryFixture(),teacher=f.users.find(u=>u.role==='teacher')!;
  f.applications=[{id:'application:teacher',ownerId:teacher.id,first:'Teacher',last:'Example',email:'teacher@example.test',qualification:'IELTS 8',status:'approved',submittedAt:1,evidence:'PRIVATE_CERTIFICATE_TOKEN'}];
  const h=repositoryHarness(f),p:Principal={userId:'fixture:admin',role:'admin'};
  const {repositories:r}=h.createAccess(()=>p);
  try{
   const before=await r.users.managedDetail!(teacher.id);if(!before.ok)throw Error(before.error.message);
   expect(before.value.qualification).toMatchObject({applicationId:'application:teacher',description:'IELTS 8',applicationStatus:'approved'});
   expect(JSON.stringify(before.value)).not.toContain('PRIVATE_CERTIFICATE_TOKEN');
   const input:ManagedProfileInput={name:'Updated teacher',shortName:'Teacher',phone:'+84 123456',bio:'Teaching experience'};
   const result=await r.users.updateManagedProfile!(teacher.id,input,{expectedRevision:0,operationId:'profile-1'});
   expect(result.ok).toBe(false);
   expect(h.persisted().users.find(u=>u.id===teacher.id)?.name).toBe(teacher.name);
   expect(h.persisted().applications).toEqual(f.applications);
   expect(h.persisted().revision).toBe(0);
  }finally{h.storage.dispose();}
 });
 it('denies non-admin read/write and reports real student activity',async()=>{
  const h=repositoryHarness();let p:Principal={userId:'fixture:admin',role:'admin'};
  const {repositories:r}=h.createAccess(()=>p);
  try{
   const detail=await r.users.managedDetail!('fixture:student:a');if(!detail.ok)throw Error(detail.error.message);
   expect(detail.value.activity.attempts).toBe(1);expect(detail.value.qualification).toBeUndefined();
   p={userId:'fixture:student:a',role:'student'};
   expect((await r.users.managedDetail!('fixture:student:b')).ok).toBe(false);
   expect((await r.users.updateManagedProfile!('fixture:student:b',{name:'Other',shortName:'',phone:'',bio:''},{expectedRevision:0,operationId:'forbidden'})).ok).toBe(false);
  }finally{h.storage.dispose();}
 });
});
