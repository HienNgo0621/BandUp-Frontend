// Local mock-only practice projection. Never exposes answer keys or draft question sets.
import {practiceItems} from '../../data/practiceContent';
import {authorTypeLabel} from './questionAuthoring';
import type {DomainSnapshot} from './schema';
export type SubjectiveSkill='Writing'|'Speaking';
export interface SubjectiveQuestion {id:string;prompt:string;context?:string;imageRef?:string}
export interface SubjectivePart {id:string;title:string;skill:SubjectiveSkill;part:string;source?:string;coverRef?:string;questionTypes?:string[];questions:SubjectiveQuestion[];context?:string;imageRef?:string}
export interface PracticeAnswer {questionId:string;prompt?:string;context?:string;imageRef?:string;text?:string;audioRef?:string;seconds?:number}
export interface PracticeReview {partId:string;part:string;context?:string;imageRef?:string;sampleDiagram?:boolean;answers:PracticeAnswer[]}
export interface PracticeSubmission {partId:string;durationSeconds:number;answers:PracticeAnswer[]}
export const subjectiveParts=(snapshot:DomainSnapshot,skill:SubjectiveSkill):SubjectivePart[]=>{
 const samples=practiceItems[skill].map(item=>({id:item.id,title:item.title,skill,part:item.tag,source:'BandUp sample',questionTypes:item.tags.filter(t=>t!==item.tag),questions:(skill==='Writing'?[item.prompt??item.description]:item.prompts??[]).map((prompt,i)=>({id:item.id+':'+i,prompt}))}));
 const authored=snapshot.questionBank.filter(q=>q.status==='Published'&&q.skill===skill&&q.authoring?.test.status==='PUBLISHED').flatMap(q=>q.authoring!.test.sections.map(s=>({id:q.id+':'+s.id,title:q.title,skill,part:(skill==='Writing'?'Task ':'Part ')+s.part_number,source:q.source,coverRef:q.authoring!.test.coverRef,questionTypes:[...new Set(s.question_groups.map(g=>authorTypeLabel(g.question_type)))],context:s.context_content,imageRef:s.media_url||undefined,questions:s.question_groups.flatMap(g=>g.questions.map(x=>({id:x.id,prompt:x.question_text,context:[g.instruction,g.group_content].filter(Boolean).join('\n'),imageRef:g.image_ref})))}))).filter(p=>p.questions.length);
 return [...authored,...samples];
};
export function parsePracticeAnswers(content:string|undefined):PracticeAnswer[]{
 try{const p=JSON.parse(content??'');if(p.kind!=='bandup-local-practice'||!Array.isArray(p.answers))return [];return p.answers.filter((a:PracticeAnswer)=>typeof a?.questionId==='string'&&typeof a.audioRef==='string'&&/^bandup-media:[\w-]{1,100}$/.test(a.audioRef));}catch{return [];}
}

export function readLocalPractice(content:string|undefined):PracticeAnswer[]|undefined{
 try{const p=JSON.parse(content??'');if(p.kind!=='bandup-local-practice'||!Array.isArray(p.answers)||!p.answers.length||p.answers.some((a:PracticeAnswer)=>!a||typeof a.questionId!=='string'))return;return p.answers;}catch{return;}
}

export const validMediaReference=(v:unknown):v is string=>typeof v==='string'&&/^bandup-media:[\w-]{1,100}$/.test(v);
export function buildPracticeReview(snapshot:DomainSnapshot,submission:DomainSnapshot['submissions'][number]):PracticeReview|undefined{
 const answers=readLocalPractice(submission.content);if(!answers||!submission.taskId||!['Writing','Speaking'].includes(submission.skill))return;
 const part=subjectiveParts(snapshot,submission.skill as SubjectiveSkill).find(x=>x.id===submission.taskId);
 let captured=false;let saved:Record<string,unknown>={};try{const parsed=JSON.parse(submission.content??'');if(parsed.review&&typeof parsed.review==='object'){saved=parsed.review;captured=true;}}catch{}
 const str=(v:unknown)=>typeof v==='string'?v:undefined;
 const image=captured?saved.imageRef:part?.imageRef;
 return {partId:submission.taskId,part:str(saved.part)??part?.part??'Practice',context:captured?str(saved.context):part?.context,imageRef:validMediaReference(image)?image:undefined,sampleDiagram:saved.sampleDiagram===true||submission.taskId==='w1',answers:answers.map(a=>{
  const q=part?.questions.find(x=>x.id===a.questionId),ref=captured?a.imageRef:a.imageRef??q?.imageRef;
  return {questionId:a.questionId,prompt:captured?str(a.prompt):str(a.prompt)??q?.prompt,context:captured?str(a.context):str(a.context)??q?.context,imageRef:validMediaReference(ref)?ref:undefined,text:str(a.text),audioRef:validMediaReference(a.audioRef)?a.audioRef:undefined,seconds:typeof a.seconds==='number'&&Number.isFinite(a.seconds)?a.seconds:undefined};
 })};
}
export const practiceReviewSnapshot=(part:SubjectivePart)=>({part:part.part,context:part.context,imageRef:part.imageRef,sampleDiagram:part.id==='w1'});
