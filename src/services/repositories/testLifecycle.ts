import {withListeningMedia,estimatedListeningBand} from '../domain/objectivePractice';
import type { DomainSnapshot } from '../domain/schema';
import { failure, type Result } from '../domain/contracts';
import { isAuthorTest, toQuestionBank, validateTest, type AuthorTest } from '../domain/questionAuthoring';
import type { QuestionBankSet, TestLifecycle } from '../../types/question-bank';
import type { ReadingReviewSnapshot } from '../../types/exam';
import { scoreObjective, resultHistoryId } from './attemptWorkflow';
import { buildReadingReview } from './readingReview';
import {estimatedAcademicBand} from '../domain/partPractice';

export type LifecycleRequest =
  | {kind:'clone'|'archive'|'trash'|'purge'|'restore'; id:string; reason:string}
  | {kind:'minor'; id:string; reason:string; test:AuthorTest; tags:string[]}
  | {kind:'key'; id:string; reason:string; test:AuthorTest; regrade:boolean};
export interface LifecycleOutcome {id:string; message:string; regraded:number; skipped:number}
const ok=<T,>(value:T):Result<T>=>({ok:true,value});
const invalid=(message:string)=>failure('validation',message);
const blocked=(message:string)=>failure('invalid-state',message);
const copy=<T,>(value:T):T=>JSON.parse(JSON.stringify(value)) as T;
const equal=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
export const lifecycleOf=(row:QuestionBankSet):TestLifecycle=>row.lifecycle??{familyId:row.id,version:1,parentId:'',tags:[],events:[]};
export const mockReferenceCount=(s:DomainSnapshot,id:string)=>s.questionBank.filter(r=>r.id!==id&&r.mockDefinition?.components.some(c=>c.setId===id)).length;
export const familyRows=(s:DomainSnapshot,row:QuestionBankSet)=>s.questionBank.filter(r=>lifecycleOf(r).familyId===lifecycleOf(row).familyId);
function event(row:QuestionBankSet, actorId:string, at:number, action:string, reason:string):TestLifecycle {
 const l=lifecycleOf(row);return {...l,events:[...l.events,{actorId,at,action,reason}]};
}
export function captureContent(row:QuestionBankSet):ReadingReviewSnapshot|undefined {
 const source=withListeningMedia(row);return source.sections?.length?copy({title:source.title,sections:source.sections}):undefined;
}
/** Before editing existing published content, pin active objective attempts and
 * preserve verifiable completed results. Never manufacture historical detail. */
function pinLegacy(s:DomainSnapshot,row:QuestionBankSet){
 const content=captureContent(row);if(!content)return;
 for(const a of s.attempts){
  if(a.questionSetId!==row.id||a.readingReviewSnapshot||!(a.skill==='Reading'||a.skill==='Listening'))continue;
  if(a.status==='in_progress'){a.readingReviewSnapshot=copy(content);continue;}
  if(a.status!=='completed'||row.status!=='Published'||!row.authoring||typeof row.updatedAt!=='number'||typeof a.submittedAt!=='number'||row.updatedAt>a.submittedAt||row.authoring.audit.some(e=>e.at>a.submittedAt!))continue;
  const h=s.practiceHistory.find(x=>x.id===resultHistoryId(a.id)&&x.ownerId===a.ownerId&&x.userId===a.userId&&x.skill===a.skill&&x.timestamp===a.submittedAt&&x.score===a.result.score);
  if(h&&buildReadingReview(content,a.answers,a.result,'legacy-verified'))a.readingReviewSnapshot={...copy(content),origin:'legacy-verified'};
 }
}
/** Rebuild ONLY the permitted fields against the stored test, not caller trust. */
export function allowedEdit(base:AuthorTest,input:AuthorTest,kind:'minor'|'key'):AuthorTest|undefined {
 if(!isAuthorTest(input)||input.id!==base.id||input.status!=='PUBLISHED')return undefined;
 const candidate=copy(base);
 if(kind==='minor'){candidate.title=input.title;candidate.source=input.source;if(input.coverRef)candidate.coverRef=input.coverRef;else delete candidate.coverRef;if((base.skill==='READING'||base.skill==='LISTENING')&&input.partPractice!==undefined){if(!equal(base.partPractice?.audioRanges,input.partPractice.audioRanges))return undefined;}if((base.skill==='READING'||base.skill==='LISTENING')&&input.partPractice!==undefined)candidate.partPractice=copy(input.partPractice);}
 for(const [si,s] of candidate.sections.entries()){
  const i=input.sections[si];if(!i||i.id!==s.id)return undefined;
  for(const [gi,g] of s.question_groups.entries()){
   const ig=i.question_groups[gi];if(!ig||ig.id!==g.id)return undefined;
   if(kind==='minor')g.instruction=ig.instruction;
   for(const [qi,q] of g.questions.entries()){
    const iq=ig.questions[qi];if(!iq||iq.id!==q.id)return undefined;
    if(kind==='minor'){q.question_text=iq.question_text;q.explanation=iq.explanation;}
    else q.correct_answers=[...iq.correct_answers];
   }
  }
 }
 return equal(candidate,input)?candidate:undefined;
}
export function applyLifecycle(s:DomainSnapshot, input:unknown,actorId:string,at:number,newId:()=>string):Result<LifecycleOutcome>{
 if(!input||typeof input!=='object'||Array.isArray(input))return invalid('Invalid lifecycle request.');
 const req=input as LifecycleRequest;
 if(typeof req.id!=='string'||typeof req.reason!=='string'||!req.reason.trim()||req.reason.length>1000||!['clone','archive','trash','purge','restore','minor','key'].includes(req.kind))return invalid('A reason is required (maximum 1000 characters).');
 const row=s.questionBank.find(x=>x.id===req.id);if(!row)return failure('not-found','Test not found.');
 const meta=lifecycleOf(row), attempts=s.attempts.filter(a=>a.questionSetId===row.id), refs=mockReferenceCount(s,row.id), family=familyRows(s,row);
 if(meta.events.length>=2000)return blocked('Audit limit reached.');
 const result=(message:string,id=row.id,regraded=0,skipped=0)=>ok({id,message,regraded,skipped});
 const log=(action:string)=>event(row,actorId,at,action,req.reason.trim());
 if(req.kind==='clone'){
  if(row.status!=='Published'||!row.authoring)return blocked('Only published authored tests can be versioned.');
  if(family.some(r=>r.status==='Draft'))return blocked('A draft version already exists. Open that draft.');
  const test=copy(row.authoring.test);test.id=newId();test.status='DRAFT';
  for(const sec of test.sections){const oldId=sec.id;sec.id=newId();for(const r of test.partPractice?.audioRanges??[])if(r.partId===oldId)r.partId=sec.id;for(const g of sec.question_groups){g.id=newId();for(const q of g.questions)q.id=newId();}}
  const draft=toQuestionBank(test,[{actorId,at,action:'create'}],at,at);
  draft.lifecycle={familyId:meta.familyId,version:Math.max(...family.map(r=>lifecycleOf(r).version))+1,parentId:row.id,tags:[...meta.tags],events:[{actorId,at,action:'clone',reason:req.reason.trim()}]};
  // Persist the root family metadata too, to make the lineage explicit.
  row.lifecycle=meta;s.questionBank.push(draft);return result('New draft version created. The current version stays published.',draft.id);
 }
 if(req.kind==='archive'||req.kind==='trash'||req.kind==='purge'){
  if(!['Published','Draft','Archived','Deleted'].includes(row.status))return blocked('This legacy status cannot be changed.');
  if(refs)return blocked('This version is referenced by a mock test. Remove that dependency first.');
  if(req.kind==='purge'){
   if(row.status!=='Deleted'||attempts.length||family.some(r=>r.id!==row.id&&lifecycleOf(r).parentId===row.id))return blocked('Permanent deletion requires Trash, zero attempts and no dependent versions.');
   s.questionBank=s.questionBank.filter(r=>r.id!==row.id);return result('Test permanently deleted.');
  }
  if(row.status==='Deleted')return blocked('Restore the test first.');
  if(req.kind==='archive'&&row.status==='Draft')return blocked('Move an unused draft to Trash instead.');
  if(attempts.length||req.kind==='archive'){
   pinLegacy(s,row);row.status='Archived';row.lifecycle=log('archive');row.updatedAt=at;return result('Test archived. Existing attempts and results are retained.');
  }
  if(family.some(r=>r.id!==row.id&&lifecycleOf(r).parentId===row.id))return blocked('A newer version depends on this version. Archive it instead.');
  row.lifecycle={...log('trash'),deletedFrom:row.status};row.status='Deleted';row.updatedAt=at;return result('Test moved to Trash.');
 }
 if(req.kind==='restore'){
  if(row.status!=='Deleted')return blocked('Only trashed tests can be restored.');
  if(meta.deletedFrom==='Draft'&&family.some(r=>r.id!==row.id&&r.status==='Draft'))return blocked('A draft version already exists.');
  row.status=meta.deletedFrom==='Draft'?'Draft':'Archived';row.lifecycle=log('restore');row.updatedAt=at;return result('Test restored. Published content is restored as archived, not automatically made public.');
 }
 if(req.kind!=='minor'&&req.kind!=='key')return invalid('Unknown action.');
 if(row.status!=='Published'||!row.authoring)return blocked('Only the current published authored version supports this edit.');
 if(req.kind==='key'&&!(row.skill==='Reading'||row.skill==='Listening'))return blocked('Answer key corrections apply to objective skills only.');
 if(req.kind==='key'&&typeof req.regrade!=='boolean')return invalid('Choose whether to re-grade.');
 if(req.kind==='minor'&&(!Array.isArray(req.tags)||req.tags.length>30||req.tags.some(t=>typeof t!=='string'||!t.trim()||t.length>60)))return invalid('Use up to 30 tags of 60 characters each.');
 const candidate=allowedEdit(row.authoring.test,req.test,req.kind);if(!candidate)return blocked('This change requires a new major version.');
 const issues=validateTest(candidate,true);if(issues.length)return invalid(issues[0].path+': '+issues[0].message);
 if(row.authoring.audit.length>=2000)return blocked('Authoring audit limit reached.');
 pinLegacy(s,row);
 const next=toQuestionBank(candidate,[...row.authoring.audit,{actorId,at,action:'update'}],row.createdAt??at,at);
 next.lifecycle={...log(req.kind),tags:req.kind==='minor'?[...new Set(req.tags.map(t=>t.trim()))]:meta.tags};
 let regraded=0,skipped=0;
 if(req.kind==='key'&&req.regrade){
  const fresh=next.sections?.flatMap(sec=>sec.groups.flatMap(g=>g.questions))??[];
  const keys=new Map(fresh.map(q=>[q.id,q]));
  for(const a of attempts){
   if(a.status!=='completed'||a.skill!==row.skill)continue;
   if(a.result.skillScores!==undefined||(a.result.band!==undefined&&a.skill!=='Reading'&&a.skill!=='Listening')){skipped++;continue;}
   const original=a.readingReviewSnapshot;
   const h=s.practiceHistory.find(x=>x.id===resultHistoryId(a.id)&&x.ownerId===a.ownerId&&x.userId===a.userId&&x.skill===a.skill&&x.timestamp===a.submittedAt&&x.score===a.result.score);
   if(!original||!h||!buildReadingReview(original,a.answers,a.result,'captured')||(a.gradeHistory?.length??0)>=100){skipped++;continue;}
   const revised=copy(original);let valid=true;
   const oldQuestions=revised.sections.flatMap(sec=>sec.groups.flatMap(g=>g.questions));
   if(!a.partId&&oldQuestions.length!==keys.size){skipped++;continue;}
   for(const q of oldQuestions){const k=keys.get(q.id);if(!k||typeof k.answerKey!=='string'){valid=false;break;}q.answerKey=k.answerKey;q.acceptedAnswers=[...(k.acceptedAnswers??[])];}
   const grade=valid?scoreObjective(oldQuestions,a.answers):null;
   if(!grade?.ok){skipped++;continue;}
   a.gradeHistory=[...(a.gradeHistory??[]),{actorId,at,reason:req.reason.trim(),result:copy(a.result),snapshot:copy(original)}];
   if(a.skill==='Reading'&&!a.partId&&oldQuestions.length===40&&typeof grade.value.correct==='number')grade.value.band=estimatedAcademicBand(grade.value.correct);
   if(a.skill==='Listening'&&!a.partId&&oldQuestions.length===40&&typeof grade.value.correct==='number')grade.value.band=estimatedListeningBand(grade.value.correct);
   a.result=grade.value;a.readingReviewSnapshot=revised;h.score=grade.value.score;regraded++;
  }
 }
 s.questionBank=s.questionBank.map(r=>r.id===next.id?next:r);
 return result(req.kind==='minor'?'Minor changes saved. Existing scores are unchanged.':`Answer key saved. ${regraded} re-graded; ${skipped} skipped.`,row.id,regraded,skipped);
}
/** Called inside the same compare-and-swap as publishing the new version. */
export function publishLifecycle(s:DomainSnapshot,previous:QuestionBankSet|undefined,next:QuestionBankSet,actorId:string,at:number):Result<void>{
 if(!previous?.lifecycle)return ok(undefined);
 const m=previous.lifecycle;next.lifecycle=m;
 if(!m.parentId||next.status!=='Published')return ok(undefined);
 const current=familyRows(s,previous).filter(r=>r.status==='Published');
 if(current.length!==1||current[0].id!==m.parentId)return blocked('The original published version has changed. Refresh before publishing.');
 const old=current[0];if(mockReferenceCount(s,old.id))return blocked('The current version is used by a mock test. Resolve its dependency before publishing a replacement.');
 if(lifecycleOf(old).events.length>=2000||m.events.length>=2000)return blocked('Audit limit reached.');
 pinLegacy(s,old);old.lifecycle=event(old,actorId,at,'superseded','Published version '+m.version);old.status='Archived';old.updatedAt=at;
 next.lifecycle=event(next,actorId,at,'publish-version','Replaced version '+lifecycleOf(old).version);return ok(undefined);
}
