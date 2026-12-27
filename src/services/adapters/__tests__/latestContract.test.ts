import {describe,it,expect} from 'vitest';
import type {HttpRequest,HttpTransport} from '../../http/httpTransport';
import {failure,type OwnedForumPost,type Result} from '../../domain/contracts';
import {learningAdapter,mapTargets,mapTargetsOutput} from '../learningAdapter';
import {applicationAdapter,mapApplication,mapApplicationRow} from '../applicationAdapter';
import {gradingAdapter,mapGradeOutput} from '../gradingAdapter';
import {recoveryAdapter} from '../recoveryAdapter';
import {mapForumPost} from '../forumAdapter';
import {createApiAuthService} from '../../auth/apiAuthService';
import {placementAdapter} from '../placementAdapter';
const uid='00000000-0000-4000-8000-000000000001',sid='00000000-0000-4000-8000-000000000002',pid='00000000-0000-4000-8000-000000000003',tid='00000000-0000-4000-8000-000000000004';
const time='2026-12-27T01:00:00.000Z';
const target={bands:{overall:7,listening:null,reading:7.5,writing:null,speaking:6},examDate:null,updatedAt:time};
const application={id:pid,status:'REJECTED',certificateName:'Applicant',introduction:'Qualifications',decisionReason:'Unreadable file',createdAt:time,decidedAt:time,history:[],files:[{key:'teacher-evidence/file.pdf',name:'file.pdf',kind:'LANGUAGE_CERTIFICATE',contentType:'application/pdf',size:1024}]};
const grade={id:pid,skill:'WRITING',scores:{taskResponse:7,coherenceCohesion:6,lexicalResource:7,grammaticalRange:6},overallBand:6.5,feedback:'Feedback',teacher:{id:tid,displayName:'Teacher',active:true,verified:true,avatarUrl:null},createdAt:time,editedAt:null};
const detail={id:sid,section:{id:pid,title:'Task 2',skill:'WRITING',part:2,category:'DISCUSSION'},author:{id:uid,displayName:'Student',avatarUrl:null,active:true},visibility:'PUBLIC',wordCount:20,upvotes:1,commentCount:0,myVote:false,grading:null,editedAt:time,createdAt:time,deleted:false,durationSeconds:300,answers:[],permissions:{canEdit:false,canDelete:false,canChangeVisibility:false,canVote:true,canComment:true,canGrade:true,canEditGrading:false}};
const teacher={userId:tid,role:'teacher' as const};
function fixture(fn:(request:HttpRequest<unknown>)=>unknown){
 const calls:HttpRequest<unknown>[]=[];
 const t:HttpTransport={async request<T>(req:HttpRequest<T>):Promise<Result<T>>{calls.push(req);return req.decode(fn(req));}};
 return {t,calls};
}
describe('27 Dec BE contract adapters',()=>{
 it('maps target keys and nulls without using a mock fallback',()=>{expect(mapTargets(target)).toEqual({bands:{Overall:7,Reading:7.5,Speaking:6},examDate:''});expect(mapTargetsOutput({bands:{Writing:5.5},examDate:''})).toEqual({bands:{overall:null,listening:null,reading:null,writing:5.5,speaking:null},examDate:null});});
 it('PUT replaces targets in the exact API envelope',async()=>{const {t,calls}=fixture(()=>target);expect((await learningAdapter(t).saveTargets({bands:{Overall:7},examDate:''})).ok).toBe(true);expect(calls[0]).toMatchObject({path:'/users/me/learning-targets',method:'PUT',body:{bands:{overall:7,reading:null},examDate:null}});});
 it('requests recovery without revealing account existence and accepts empty confirmation',async()=>{const {t,calls}=fixture(r=>r.path.endsWith('/confirm')?undefined:{message:'If an account exists'});expect((await recoveryAdapter(t).request(' a@example.com ')).ok).toBe(true);expect((await recoveryAdapter(t).confirm('token','password123')).ok).toBe(true);expect(calls.map(c=>[c.path,c.body])).toEqual([['/auth/password-reset',{email:'a@example.com'}],['/auth/password-reset/confirm',{token:'token',newPassword:'password123'}]]);});
 it('maps application status, files and earlier history',()=>{expect(mapApplication(application)).toMatchObject({status:'REJECTED',files:[{key:'teacher-evidence/file.pdf',kind:'LANGUAGE_CERTIFICATE'}],decidedAt:Date.parse(time)});expect(mapApplicationRow({id:pid,status:'PENDING',certificateName:'A',applicant:{id:uid,email:'a@example.com',displayName:null},fileCount:1,submissionCount:1,createdAt:time,decidedAt:null}).applicant.name).toBe('a@example.com');});
 it('resubmits existing file keys without uploading again and sends rejection reasons only when needed',async()=>{const {t,calls}=fixture(()=>application);const a=applicationAdapter(t);expect((await a.submit({certificateName:' Applicant ',introduction:' Qualifications ',files:[],keep:[{key:'old-key',name:'certificate.pdf',kind:'OTHER'}]})).ok).toBe(true);expect(calls[0]).toMatchObject({path:'/teacher-application',method:'POST',body:{certificateName:'Applicant',introduction:'Qualifications',files:[{key:'old-key',name:'certificate.pdf',kind:'OTHER'}]}});expect((await a.decide(pid,'APPROVED','unneeded')).ok).toBe(true);expect(calls[1].body).toEqual({decision:'APPROVED'});expect((await a.decide(pid,'REJECTED','')).ok).toBe(false);});
 it('maps teacherStatus/verified from profile',async()=>{const {t}=fixture(()=>({id:tid,email:'teacher@example.com',role:'TEACHER',status:'ACTIVE',teacherStatus:'APPROVED',verified:true,displayName:'Teacher',avatarUrl:null,createdAt:time,updatedAt:time}));expect(await createApiAuthService(t).me()).toMatchObject({ok:true,value:{teacherStatus:'APPROVED',verified:true,role:'teacher'}});});
 it('uses correct rubric keys and rejects fractional criteria',()=>{expect(mapGradeOutput('Speaking',{bandScore:6.5,rubricScores:[7,6,7,6],feedback:' Feedback '})).toEqual({scores:{fluencyCoherence:7,lexicalResource:6,grammaticalRange:7,pronunciation:6},feedback:'Feedback'});expect(()=>mapGradeOutput('Writing',{bandScore:6.5,rubricScores:[6.5,7,7,6],feedback:'Feedback'})).toThrow();});
 it('maps graded post, verified teacher and real permissions',()=>{const p=mapForumPost({...detail,grading:grade,permissions:{...detail.permissions,canGrade:false,canEditGrading:true}},teacher,true);expect(p).toMatchObject({graded:true,reviewable:false,gradeEditable:true,apiBand:6.5,practiceGrade:{bandScore:6.5,verified:true,rubricScores:[7,6,7,6]},apiEditedAt:time});});
 it('submits the observed edit timestamp, not a freshly fetched value',async()=>{const {t,calls}=fixture(()=>grade);const observed=new Map<string,OwnedForumPost>([[sid,mapForumPost(detail,teacher,true)]]);const a=gradingAdapter(t,()=>teacher,async()=>failure('not-ready','Never call'),observed);const r=await a.grade(sid,{apiEditedAt:null,bandScore:6.5,rubricScores:[7,6,7,6],feedback:'Feedback'});expect(r.ok).toBe(true);expect(calls[0]).toMatchObject({method:'POST',path:`/forum/submissions/${sid}/grading`,body:{submissionEditedAt:null,scores:grade.scores,feedback:'Feedback'}});});
 it('maps section placement to nullable practiceTestId',async()=>{const {t,calls}=fixture(()=>({id:sid}));expect((await placementAdapter(t).move(sid,null)).ok).toBe(true);expect(calls[0]).toMatchObject({method:'PUT',path:`/admin/practice-sections/${sid}/placement`,body:{practiceTestId:null}});});
});
