import {describe,it,expect} from 'vitest';
import {repositoryHarness} from '../../../test/repositoryHarness';
import {createRepositoryFixture} from '../mockFixtures';
import type {Principal} from '../../domain/contracts';
import {createTeacherEvidenceService} from '../../../runtime/teacherEvidence';
import type {DomainSnapshot} from '../../domain/schema';
import {serializeSnapshot,inspectSnapshot} from '../../storage/snapshotCodec';
const professional={phone:'+84 123456',ieltsBand:'8.5',certificateType:'IELTS Academic',experience:'Teaching experience',qualifications:'Current qualifications'};
describe('Owner profile management',()=>{
 it('updates own professional information, projects it to Admin, and preserves the original application and other accounts',async()=>{
  const f=createRepositoryFixture(),teacher=f.users.find(u=>u.role==='teacher')!;teacher.profile={...teacher.profile,details:{IELTS:'7.0',Certificate:'Original certificate',bandupContactPhone:'0123',bandupProfileBio:'Original experience'}};
  f.applications=[{id:'original-application',ownerId:teacher.id,first:'Original',last:'Teacher',email:'teacher@example.test',qualification:'Original qualification',status:'approved',submittedAt:1,evidence:'original-token'}];
  const h=repositoryHarness(f);let p:Principal={userId:teacher.id,role:'teacher'};const r=h.createAccess(()=>p).repositories;
  try{const me=await r.users.me();expect(me).toMatchObject({ok:true,value:{professionalProfile:{ieltsBand:'7.0',qualifications:'Original qualification'}}});
   const saved=await r.users.updateProfile({name:teacher.name,professionalProfile:professional},{expectedRevision:0,operationId:'self-professional'});if(!saved.ok)throw Error(saved.error.message);
   expect(saved.value.value.professionalProfile).toEqual(professional);expect(h.persisted().applications).toEqual(f.applications);expect(h.persisted().users.find(u=>u.id===teacher.id)?.profile?.details?.IELTS).toBe('7.0');
   p={userId:'fixture:admin',role:'admin'};expect(await r.users.managedDetail!(teacher.id)).toMatchObject({ok:true,value:{professionalProfile:professional,qualification:{ielts:'7.0',description:'Original qualification',applicationStatus:'approved'}}});
   p={userId:'fixture:student:a',role:'student'};expect((await r.users.updateProfile({name:'Student',professionalProfile:professional},{expectedRevision:saved.value.revision,operationId:'student-denied'})).ok).toBe(false);expect((await r.users.managedDetail!(teacher.id)).ok).toBe(false);
   p={userId:teacher.id,role:'teacher'};expect((await r.users.updateProfile({name:teacher.name,professionalProfile:{...professional,ieltsBand:'10'}},{expectedRevision:saved.value.revision,operationId:'invalid-band'})).ok).toBe(false);
   expect(h.persisted().users.filter(u=>u.id!==teacher.id)).toEqual(f.users.filter(u=>u.id!==teacher.id));
  }finally{h.storage.dispose();}
 });
 it('appends certificate requests with owner/admin-only access and never overwrites original bytes or approval',async()=>{
  const f=createRepositoryFixture();const originalId='development:application:11111111-1111-1111-1111-111111111111';
  const teacher={...f.users.find(u=>u.role==='teacher')!,id:'development:teacher:22222222-2222-2222-2222-222222222222',email:'owner@example.test'};f.users.push(teacher);
  f.applications=[{id:originalId,ownerId:teacher.id,first:'Original',last:'Teacher',email:teacher.email,qualification:'Original qualification',status:'approved',submittedAt:1,evidence:'local-evidence:'+originalId}];
  const h=repositoryHarness(f);const stored=new Map<string,File[]>([[originalId,[new File(['original'],'original.pdf',{type:'application/pdf'})]]]);
  let owner:{userId:string;token:string}|null={userId:teacher.id,token:'owner'},admin:{userId:string;token:string}|null=null;
  const readSnapshot=async():Promise<DomainSnapshot>=>{const raw=await h.storage.read();if(!raw.ok||raw.value===null)throw Error('read failed');const encoded=serializeSnapshot(raw.value);if(!encoded.ok)throw Error('encode failed');const result=inspectSnapshot(encoded.value);if(!result.ok||result.value.version!==2)throw Error('snapshot invalid');return result.value.snapshot;};
  const service=createTeacherEvidenceService({readSnapshot,storage:h.storage,files:{save:async(id,files)=>{if(stored.has(id))throw Error('overwrite');stored.set(id,files);},read:async id=>stored.get(id)??[]},teacherTicket:()=>owner,adminTicket:()=>admin});
  try{expect((await service.teacherEvidenceFile(teacher.id,originalId))[0].name).toBe('original.pdf');
  await expect(service.submitTeacherEvidence(teacher.id,'supplement',[new File(['bad'],'bad.exe',{type:'application/octet-stream'})])).rejects.toThrow();
  await service.submitTeacherEvidence(teacher.id,'replacement-request',[new File(['replacement'],'new.pdf',{type:'application/pdf'})]);
  const rows=await service.teacherEvidenceList(teacher.id);expect(rows.map(r=>r.kind)).toEqual(['original','replacement-request']);expect(stored.get(originalId)?.[0].name).toBe('original.pdf');expect(h.persisted().applications).toEqual(f.applications);
  owner={userId:'fixture:teacher:b',token:'other'};await expect(service.teacherEvidenceFile(teacher.id,rows[1].id)).rejects.toThrow();await expect(service.submitTeacherEvidence(teacher.id,'supplement',[new File(['x'],'x.pdf',{type:'application/pdf'})])).rejects.toThrow();
  owner=null;admin={userId:'fixture:admin',token:'admin'};expect((await service.teacherEvidenceFile(teacher.id,rows[1].id))[0].name).toBe('new.pdf');await expect(service.submitTeacherEvidence(teacher.id,'supplement',[new File(['x'],'x.pdf',{type:'application/pdf'})])).rejects.toThrow();
  }finally{h.storage.dispose();}
 });
});
