import {failure,type GradePracticeInput,type OwnedForumPost,type OwnedGrade,type Principal,type Result} from '../domain/contracts';
import type {HttpTransport} from '../http/httpTransport';
import {date,decode,id,nat,num,obj,ok,pool,readPage,str,uuid} from './common';
export const scoreKeys=(skill:string)=>skill==='Speaking'?['fluencyCoherence','lexicalResource','grammaticalRange','pronunciation']:['taskResponse','coherenceCohesion','lexicalResource','grammaticalRange'];
export function mapGrade(v:unknown,postId:string,title:string,editable:boolean):OwnedGrade{
 const x=obj(v),t=obj(x.teacher),s=obj(x.scores),skill=x.skill==='WRITING'?'Writing':x.skill==='SPEAKING'?'Speaking':null;
 if(!skill)throw Error('Invalid skill');
 const rubricScores=scoreKeys(skill).map(k=>{const n=nat(s[k]);if(n>9)throw Error('Invalid criterion');return n;});
 const owner=id(t.id),createdAt=date(x.createdAt);
 return {id:id(x.id),ownerId:owner,teacherId:owner,submissionId:postId,submissionPostId:postId,submissionTitle:title,submissionSkill:skill,bandScore:num(x.overallBand),rubricScores,feedback:str(x.feedback),createdAt,updatedAt:x.editedAt==null?createdAt:date(x.editedAt),gradeEditable:editable,ownFeedbackEditable:editable};
}
export function mapGradeOutput(skill:string,input:GradePracticeInput){
 if(!['Writing','Speaking'].includes(skill)||input.rubricScores.length!==4||input.rubricScores.some(n=>!Number.isInteger(n)||n<0||n>9)||!input.feedback.trim()||input.feedback.trim().length>6000)throw Error('Invalid grading');
 return {scores:Object.fromEntries(scoreKeys(skill).map((k,i)=>[k,input.rubricScores[i]])),feedback:input.feedback.trim()};
}
export function gradingAdapter(t:HttpTransport,principal:()=>Principal|null,get:(id:string)=>Promise<Result<OwnedForumPost>>,observed:Map<string,OwnedForumPost>){
 const root='/forum/submissions';
 const teacher=()=>principal()?.role==='teacher';
 const forbidden=()=>failure('forbidden','Approved teacher access required.');
 const owned=new Map<string,OwnedGrade>();
 async function forSubmission(postId:string):Promise<Result<OwnedGrade[]>>{
  const r=await get(postId);if(!r.ok)return r;
  return ok(r.value.apiGrade?[r.value.apiGrade]:[]);
 }
 async function mine():Promise<Result<OwnedGrade[]>>{
  if(!teacher())return forbidden();
  const rows=await readPage(t,'/teacher/gradings',v=>{const x=obj(v);return id(x.submissionId);});
  if(!rows.ok)return rows;
  const details=await pool(rows.value,async postId=>{const r=await forSubmission(postId);if(!r.ok)return r;const g=r.value.find(g=>g.teacherId===principal()?.userId);return g?ok(g):failure('invalid-response','Grading record unavailable.');});
  if(details.ok)for(const g of details.value)owned.set(g.id,g);
  return details;
 }
 async function queue():Promise<Result<OwnedForumPost[]>>{
  if(!teacher())return forbidden();
  return readPage(t,'/teacher/grading-queue?sort=priority',v=>{const x=obj(v),s=obj(x.section),a=obj(x.author),skill=s.skill==='WRITING'?'Writing':s.skill==='SPEAKING'?'Speaking':undefined;if(!skill)throw Error('Invalid skill');const owner=id(a.id);return {id:id(x.submissionId),ownerId:owner,authorId:owner,authorName:a.active===true&&typeof a.displayName==='string'?a.displayName:undefined,title:str(s.title),body:'',skill,tags:[`${skill==='Writing'?'Task':'Part'} ${nat(s.part)}`],visibility:'PUBLIC',status:'published',createdAt:date(x.createdAt),reactionCount:nat(x.upvotes),reviewable:true,graded:false,apiSectionId:id(s.id),apiPriority:nat(x.priority),apiWaitingHours:nat(x.waitingHours),apiWordCount:x.wordCount==null?undefined:nat(x.wordCount),apiDuration:x.recordingSeconds==null?undefined:nat(x.recordingSeconds)} satisfies OwnedForumPost;});
 }
 async function grade(postId:string,input:GradePracticeInput):Promise<Result<OwnedGrade>>{
  if(!teacher()||!uuid.test(postId))return forbidden();
  // Use the exact detail observed before opening the form; never refresh the edit token at submission.
  const post=observed.get(postId);
  if(!post||!(input.editExisting?post.gradeEditable:post.reviewable)||post.apiEditedAt===undefined)return failure('conflict','Open the submission again before grading.');
  if(input.assessmentSkill&&input.assessmentSkill!==post.skill)return failure('validation','Assessment skill must match the submission.');
  try{
   const body=mapGradeOutput(post.skill??'',input);
   const r=await t.request({path:`${root}/${postId}/grading`,method:input.editExisting?'PUT':'POST',body:input.editExisting?body:{...body,submissionEditedAt:input.apiEditedAt===undefined?post.apiEditedAt:input.apiEditedAt},decode:decode(v=>mapGrade(v,postId,post.title,true))});
   if(r.ok){owned.set(r.value.id,r.value);observed.delete(postId);}return r;
  }catch{return failure('validation','Use four whole-number rubric scores from 0 to 9 and feedback of 1–6,000 characters.');}
 }
 async function revise(gradeId:string,input:GradePracticeInput):Promise<Result<OwnedGrade>>{
  const g=owned.get(gradeId);if(!g||g.teacherId!==principal()?.userId||!g.ownFeedbackEditable)return forbidden();
  return grade(g.submissionId,{...input,editExisting:true});
 }
 return {mine,queue,forSubmission,grade,revise};
}
