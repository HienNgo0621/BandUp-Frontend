import type {SubjectivePart} from './subjectivePractice';
import {validMediaReference} from './subjectivePractice';
import type {SubmissionVisibility} from '../../types/submission';
export interface DraftAudio {reference:string;seconds:number}
export interface SubjectiveDraft {version:1;fingerprint:string;text:Record<string,string>;audio:Record<string,DraftAudio>;flagged:string[];current:number;visibility:SubmissionVisibility;elapsed:number;updatedAt:number}
const key=(owner:string,item:SubjectivePart)=>'bandup:subjective-draft:v1:'+JSON.stringify([owner,item.id]);
export function exerciseFingerprint(item:SubjectivePart){
 const source=JSON.stringify([item.skill,item.part,item.context,item.imageRef,item.questions.map(q=>[q.id,q.prompt,q.context,q.imageRef])]);let hash=2166136261;
 for(let i=0;i<source.length;i++)hash=Math.imul(hash^source.charCodeAt(i),16777619);
 return (hash>>>0).toString(16);
}
export function readSubjectiveDraft(owner:string,item:SubjectivePart):SubjectiveDraft|null{
 try{
  const raw=localStorage.getItem(key(owner,item));if(!raw)return null;const d=JSON.parse(raw) as SubjectiveDraft;
  if(d.version!==1||d.fingerprint!==exerciseFingerprint(item)||!d.text||!d.audio||!Array.isArray(d.flagged)||!['PUBLIC','PRIVATE','ONLY_ME','TEACHER_ONLY'].includes(d.visibility)||!Number.isFinite(d.elapsed)||d.elapsed<0||!Number.isFinite(d.updatedAt))return null;
  const text:Record<string,string>={},audio:Record<string,DraftAudio>={},ids=new Set(item.questions.map(q=>q.id));
  for(const q of item.questions){if(typeof d.text[q.id]==='string')text[q.id]=d.text[q.id].slice(0,10000);const a=d.audio[q.id];if(a&&validMediaReference(a.reference)&&Number.isInteger(a.seconds)&&a.seconds>=1&&a.seconds<=600)audio[q.id]={reference:a.reference,seconds:a.seconds};}
  return {...d,text,audio,flagged:d.flagged.filter(x=>ids.has(x)),current:Number.isInteger(d.current)?Math.max(0,Math.min(item.questions.length-1,d.current)):0,elapsed:Math.min(86400,Math.floor(d.elapsed))};
 }catch{return null;}
}
export function saveSubjectiveDraft(owner:string,item:SubjectivePart,draft:Omit<SubjectiveDraft,'version'|'fingerprint'|'updatedAt'>){
 try{localStorage.setItem(key(owner,item),JSON.stringify({...draft,version:1,fingerprint:exerciseFingerprint(item),updatedAt:Date.now()}));return true;}catch{return false;}
}
export function clearSubjectiveDraft(owner:string,item:SubjectivePart){try{localStorage.removeItem(key(owner,item));return true;}catch{return false;}}
