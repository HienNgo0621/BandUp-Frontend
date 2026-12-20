import type {DomainSnapshot} from '../services/domain/schema';
import type {SnapshotPersistence} from '../services/storage/snapshotPersistence';
import {EVIDENCE_POLICY,validateEvidence} from '../services/auth/applicationDraft';
import type {SubmittedEvidenceStore} from './developmentApplications';
import {linkedTeacherApplication} from './developmentAccounts';
export type EvidenceUpdateKind='supplement'|'replacement-request';
export type TeacherEvidenceRecord={id:string;kind:'original'|EvidenceUpdateKind;submittedAt:number};
export type TeacherEvidenceTicket={userId:string;token:string};
export interface TeacherEvidenceService{
 teacherEvidenceList(userId:string):Promise<TeacherEvidenceRecord[]>;
 teacherEvidenceFile(userId:string,id:string):Promise<File[]>;
 submitTeacherEvidence(userId:string,kind:EvidenceUpdateKind,files:File[]):Promise<void>;
}
const denied=()=>new Error('Certificate evidence is unavailable for this account.');
const updateId=/^development:teacher-evidence:[a-f0-9-]{36}$/;
function updates(value:unknown):TeacherEvidenceRecord[]{
 if(value===undefined)return [];
 if(!Array.isArray(value))throw new Error('Saved certificate updates need review.');
 const out:TeacherEvidenceRecord[]=[];
 for(const row of value){if(!row||typeof row!=='object'||typeof row.id!=='string'||!updateId.test(row.id)||!['supplement','replacement-request'].includes(row.kind)||typeof row.submittedAt!=='number'||!Number.isFinite(row.submittedAt)||out.some(x=>x.id===row.id))throw new Error('Saved certificate updates need review.');out.push({id:row.id,kind:row.kind,submittedAt:row.submittedAt});}
 return out;
}
export function createTeacherEvidenceService({storage,readSnapshot,files,adminTicket,teacherTicket}:{storage:Pick<SnapshotPersistence,'compareAndSwap'>;readSnapshot:()=>Promise<DomainSnapshot>;files:SubmittedEvidenceStore;adminTicket:()=>TeacherEvidenceTicket|null;teacherTicket?:()=>TeacherEvidenceTicket|null}):TeacherEvidenceService{
 let saving=false;
 function session(userId:string,write=false){const owner=teacherTicket?.();if(owner?.userId===userId)return {ticket:owner,role:'teacher' as const};const admin=adminTicket();if(!write&&admin)return {ticket:admin,role:'admin' as const};throw denied();}
 async function authorize(userId:string,initial:ReturnType<typeof session>,write=false){
  const snapshot=await readSnapshot();const current=session(userId,write);
  if(current.role!==initial.role||current.ticket.userId!==initial.ticket.userId||current.ticket.token!==initial.ticket.token)throw denied();
  const actor=snapshot.users.find(u=>u.id===current.ticket.userId&&u.role===current.role&&u.status==='active');
  const teacher=snapshot.users.find(u=>u.id===userId&&u.role==='teacher');
  if(!actor||!teacher||(write&&teacher.status!=='active'))throw denied();
  const app=linkedTeacherApplication(snapshot,teacher);
  const original:TeacherEvidenceRecord[]=app&&app.evidence===`local-evidence:${app.id}`?[{id:app.id,kind:'original',submittedAt:app.submittedAt??0}]:[];
  const additional=updates(teacher.profile?.details?.bandupEvidenceUpdates);
  return {snapshot,teacher,additional,records:[...original,...additional]};
 }
 function validFiles(values:File[]){return Array.isArray(values)&&values.length>0&&values.length<=EVIDENCE_POLICY.maxFiles&&values.every(f=>f instanceof File&&!validateEvidence(f));}
 return {
  async teacherEvidenceList(userId){const initial=session(userId);return (await authorize(userId,initial)).records;},
  async teacherEvidenceFile(userId,id){const initial=session(userId);const first=await authorize(userId,initial);if(!first.records.some(r=>r.id===id))throw denied();const values=await files.read(id);const latest=await authorize(userId,initial);if(!latest.records.some(r=>r.id===id)||!validFiles(values))throw denied();return values;},
  async submitTeacherEvidence(userId,kind,values){
   if(saving||!['supplement','replacement-request'].includes(kind)||!validFiles(values))throw new Error('Check the certificate files before saving.');
   const initial=session(userId,true);saving=true;
   try{
    const first=await authorize(userId,initial,true);
    const record={id:'development:teacher-evidence:'+crypto.randomUUID(),kind,submittedAt:Date.now()};
    // A unique append-only file key preserves every submitted application and earlier update.
    await files.save(record.id,[...values]);
    const latest=await authorize(userId,initial,true);
    if(latest.snapshot.revision!==first.snapshot.revision)throw new Error('Saved information changed. Reload before submitting again.');
    latest.teacher.profile={...latest.teacher.profile,details:{...latest.teacher.profile?.details,bandupEvidenceUpdates:[...latest.additional.map(r=>({...r})),record]}};
    const result=await storage.compareAndSwap(latest.snapshot.revision,latest.snapshot);
    if(!result.ok)throw new Error('The update could not be confirmed. Reload before retrying.');
    await authorize(userId,initial,true);
   }finally{saving=false;}
  },
 };
}
