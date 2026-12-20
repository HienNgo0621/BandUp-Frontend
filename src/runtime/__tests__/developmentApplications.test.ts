import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { createDevelopmentApplications } from '../developmentApplications';
import { createDevelopmentFixture, findDevUser, sessionUser } from '../developmentData';
import { matchesRegisteredPassword, linkedTeacherApplication } from '../developmentAccounts';
import { createSnapshotPersistence } from '../../services/storage/snapshotPersistence';
import { serializeSnapshot, inspectSnapshot, containsCredentials } from '../../services/storage/snapshotCodec';
import { createMockRepositoryAccess } from '../../services/repositories/revisionAccess';
import type { DomainSnapshot } from '../../services/domain/schema';
import type { ApplicationDraft } from '../../services/auth/applicationDraft';

async function fixture() {
  const values = new Map<string,string>(), evidence = new Map<string,File[]>();
  const adapter = { getItem:(k:string)=>values.get(k)??null, setItem:(k:string,v:string)=>{values.set(k,v);}, removeItem:(k:string)=>{values.delete(k);} };
  const storage = createSnapshotPersistence({ keys:{canonical:'dev',journal:'dev:j',candidate:'dev:c',sourceBackup:'dev:b',provenance:'dev:p'}, storage:()=>adapter, digest:async raw=>createHash('sha256').update(raw).digest('hex') });
  expect((await storage.initialize(createDevelopmentFixture)).ok).toBe(true);
  async function readSnapshot():Promise<DomainSnapshot> {
    const raw=await storage.read(); if(!raw.ok||raw.value===null)throw Error('read failed');
    const encoded=serializeSnapshot(raw.value);if(!encoded.ok)throw Error('encode failed');
    const result=inspectSnapshot(encoded.value);if(!result.ok||result.value.version!==2)throw Error('invalid snapshot');return result.value.snapshot;
  }
  let guest:string|null='guest:1', admin:{userId:string;token:string}|null=null, failFiles=false, switchOnRead=false;
  const service=createDevelopmentApplications({storage,readSnapshot,credentials:adapter,guestTicket:()=>guest,adminTicket:()=>admin,files:{
    save:async(id,files)=>{if(failFiles)throw Error('quota');evidence.set(id,files);},read:async id=>{if(switchOnRead)admin=null;return evidence.get(id)??[];}
  }});
  return { storage,service,readSnapshot,adapter,evidence, setGuest:()=>{guest='guest:2';admin=null;}, setAdmin:()=>{guest=null;admin={userId:'fixture:admin',token:'admin:1'};}, setStudent:()=>{guest=null;admin={userId:'fixture:student:a',token:'student:1'};}, fail:()=>{failFiles=true;}, revoke:()=>{switchOnRead=true;} };
}
const password='Teacher123!';
const draft=():ApplicationDraft=>({first:'Sample',last:'Teacher',email:'Applicant.New@example.test',qualification:'Sample qualification',phone:'+84 123456',ieltsBand:'8.5',certificateType:'IELTS',experience:'Teaching experience',files:[new File(['sample bytes'],'sample.pdf',{type:'application/pdf'})]});
describe('local Teacher application lifecycle',()=>{
  it('persists actual pending linked account and evidence, protects status, approves via repository, restores approved Teacher only',async()=>{
    const f=await fixture(); try {
      const d=draft();await f.service.submit(d,password);let s=await f.readSnapshot(); const u=findDevUser(s,d.email)!;const app=linkedTeacherApplication(s,u)!;
      expect(u.role).toBe('teacher');expect(u.status).toBe('pending');expect(u.profile?.details).toMatchObject({IELTS:'8.5',Certificate:'IELTS',bandupContactPhone:'+84 123456',bandupProfileBio:'Teaching experience'});expect(app.ownerId).toBe(u.id);expect(app.id).not.toBe(u.id);expect(app.status).toBe('pending');expect(s.revision).toBe(1);expect(containsCredentials(s)).toBe(false);expect(JSON.stringify(s)).not.toContain(password);
      expect(await matchesRegisteredPassword(u,password,f.adapter)).toBe(true);expect(await matchesRegisteredPassword(u,'BandUpDev2026!',f.adapter)).toBe(false);
      const session={userId:u.id,role:u.role,issuedAt:1};expect(sessionUser(s,session)).toBeNull();
      await expect(f.service.status(d.email,'wrong')).rejects.toThrow();expect(await f.service.status(d.email,password)).toMatchObject({status:'pending'});
      await expect(f.service.submit(d,password)).rejects.toThrow(/already uses/);await expect(f.service.evidence(app.id)).rejects.toThrow();
      f.setStudent();await expect(f.service.evidence(app.id)).rejects.toThrow();f.setAdmin();expect((await f.service.evidence(app.id))[0].name).toBe('sample.pdf');
      const access=createMockRepositoryAccess({storage:f.storage,resolvePrincipal:()=>({userId:'fixture:admin',role:'admin'}),enableMutationWorkflows:true});
      const decision=await access.repositories.applications.decide(app.id,'approved','Reviewed sample',{expectedRevision:s.revision,operationId:'approve-new-teacher'});expect(decision.ok).toBe(true);
      s=await f.readSnapshot();expect(s.revision).toBe(2);expect(sessionUser(s,session)?.id).toBe(u.id);expect(s.notifications.filter(n=>n.recipientId===u.id)).toHaveLength(1);
      f.setGuest();expect(await f.service.status(d.email,password)).toMatchObject({status:'approved',decisionReason:'Reviewed sample'});
    }finally{f.storage.dispose();}
  });
  it('rejects invalid evidence and failed prerequisite writes without creating a domain account',async()=>{
    const f=await fixture();try{const d=draft();await expect(f.service.submit({...d,files:[]},password)).rejects.toThrow();f.fail();await expect(f.service.submit(d,password)).rejects.toThrow();const s=await f.readSnapshot();expect(findDevUser(s,d.email)).toBeNull();expect(s.revision).toBe(0);}finally{f.storage.dispose();}
  });
  it('does not return evidence after the admin session disappears during the read',async()=>{
    const f=await fixture();try{const d=draft();await f.service.submit(d,password);const s=await f.readSnapshot();const app=linkedTeacherApplication(s,findDevUser(s,d.email)!)!;f.setAdmin();f.revoke();await expect(f.service.evidence(app.id)).rejects.toThrow();}finally{f.storage.dispose();}
  });
});
