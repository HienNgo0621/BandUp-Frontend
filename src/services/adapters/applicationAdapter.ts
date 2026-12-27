import {failure,type OwnedApplication} from '../domain/contracts';
import type {HttpTransport} from '../http/httpTransport';
import {array,date,decode,id,nat,obj,pool,putMedia,readPage,remote,str,uploadTicket,uuid} from './common';
type ApplicationStatus='PENDING'|'APPROVED'|'REJECTED';
function status(v:unknown):ApplicationStatus{if(v==='PENDING'||v==='APPROVED'||v==='REJECTED')return v;throw Error('Invalid application status');}
const nullableString=(v:unknown)=>v==null?null:str(v);
function historyItem(v:unknown){const x=obj(v);return{id:id(x.id),status:status(x.status),decisionReason:nullableString(x.decisionReason),createdAt:date(x.createdAt),decidedAt:x.decidedAt==null?null:date(x.decidedAt)};}
function person(v:unknown){const x=obj(v);return{id:id(x.id),name:nullableString(x.displayName)??str(x.email),email:str(x.email)};}
const kinds=['LANGUAGE_CERTIFICATE','TEACHING_CERTIFICATE','DEGREE','EXPERIENCE','OTHER'] as const;
export type EvidenceKind=typeof kinds[number];
export function mapApplication(v:unknown){
 const x=obj(v);
 return {...historyItem(x),certificateName:str(x.certificateName),introduction:str(x.introduction),applicant:x.applicant?person(x.applicant):undefined,history:array(x.history,historyItem),files:array(x.files,v=>{const f=obj(v),kind=str(f.kind);if(!kinds.includes(kind as EvidenceKind))throw Error();return {key:str(f.key),name:str(f.name),kind:kind as EvidenceKind,size:nat(f.size),contentType:str(f.contentType),downloadUrl:remote(f.downloadUrl)};})};
}
export type ApplicationView=ReturnType<typeof mapApplication>;
export function mapApplicationRow(v:unknown){const x=obj(v);return{id:id(x.id),status:status(x.status),certificateName:str(x.certificateName),applicant:person(x.applicant),fileCount:nat(x.fileCount),submissionCount:nat(x.submissionCount),createdAt:date(x.createdAt),decidedAt:x.decidedAt==null?null:date(x.decidedAt)};}
export type ApplicationRow=ReturnType<typeof mapApplicationRow>;
export function mapApplicationInternal(v:ApplicationView|ApplicationRow):OwnedApplication{
 const applicant=v.applicant;if(!applicant)throw Error('Missing applicant identity');
 const names=applicant.name.trim().split(/\s+/),first=names.shift()??'';
 return {id:v.id,ownerId:applicant.id,first,last:names.join(' '),email:applicant.email,qualification:'introduction' in v?v.introduction:'',status:v.status.toLowerCase() as OwnedApplication['status'],submittedAt:v.createdAt,decidedAt:v.decidedAt,...('decisionReason' in v&&v.decisionReason?{decisionReason:v.decisionReason}:{})};
}
export type NewEvidence={file:File;kind:EvidenceKind};
export type ExistingEvidence={key:string;name:string;kind:EvidenceKind};
export function applicationAdapter(t:HttpTransport){
 const root='/teacher-application',admin='/admin/teacher-applications';
 return {
  mine:()=>t.request({path:root,decode:decode(mapApplication)}),
  async submit(input:{certificateName:string;introduction:string;files:NewEvidence[];keep:ExistingEvidence[]}){
   const certificateName=input.certificateName.trim(),introduction=input.introduction.trim();
   if(!certificateName||certificateName.length>120||!introduction||introduction.length>2000||input.keep.length+input.files.length<1||input.keep.length+input.files.length>3||input.files.some(({file})=>!['application/pdf','image/jpeg','image/png'].includes(file.type)||file.size<1||file.size>5*1024*1024||file.name.length>255))return failure('validation','Provide your certificate name, introduction and 1–3 PDF/JPEG/PNG files, max 5 MB each.');
   let files:ExistingEvidence[]=[...input.keep];
   if(input.files.length){
    const r=await t.request({path:root+'/uploads',method:'POST',body:{files:input.files.map(({file})=>({contentType:file.type,size:file.size}))},decode:decode(v=>array(obj(v).files,v=>({...uploadTicket(v),key:str(obj(v).key)})))});
    if(!r.ok)return r;if(r.value.length!==input.files.length)return failure('invalid-response','Evidence upload count mismatch.');
    const saved=await pool(r.value,(ticket,i)=>putMedia(ticket,input.files[i].file));if(!saved.ok)return saved;
    files=files.concat(r.value.map((ticket,i)=>({key:ticket.key,name:input.files[i].file.name,kind:input.files[i].kind})));
   }
   return t.request({path:root,method:'POST',body:{certificateName,introduction,files:files.map(({key,name,kind})=>({key,name,kind}))},decode:decode(mapApplication)});
  },
  list:()=>readPage(t,admin,mapApplicationRow),
  pending:()=>readPage(t,admin+'?status=PENDING',mapApplicationRow),
  detail:(applicationId:string)=>uuid.test(applicationId)?t.request({path:admin+'/'+applicationId,decode:decode(v=>{const a=mapApplication(v);if(a.id!==applicationId)throw Error();return a;})}):Promise.resolve(failure('validation','Invalid application ID.')),
  decide:(applicationId:string,decision:'APPROVED'|'REJECTED',reason:string)=>{
   if(!uuid.test(applicationId)||decision==='REJECTED'&&(!reason.trim()||reason.trim().length>1000))return Promise.resolve(failure('validation','A rejection reason is required (1–1,000 characters).'));
   return t.request({path:admin+'/'+applicationId+'/decision',method:'PUT',body:decision==='APPROVED'?{decision}:{decision,reason:reason.trim()},decode:decode(v=>{const a=mapApplication(v);if(a.id!==applicationId)throw Error();return a;})});
  },
 };
}
