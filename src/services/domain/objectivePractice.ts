import type { QuestionBankSet } from '../../types/question-bank';
import type { PracticeSection } from '../../types/practice';
import {resolveActivity,validatePartPractice} from './partPractice';

export type ObjectiveSkill = 'Reading'|'Listening';
export const isObjectiveSkill = (skill:unknown):skill is ObjectiveSkill => skill==='Reading'||skill==='Listening';
export function scopedSections<T extends {id:string}>(sections:T[],partId?:string):T[] {
 if(!partId)return sections;
 const matching=sections.filter(s=>s.id===partId);
 return matching.length===1?matching:[];
}
/** Audio stays in the original authoring record. Attach references (not bytes) to
 * detached sections at read/start time, and freeze them in the existing attempt snapshot. */
export function withListeningMedia(set:QuestionBankSet):QuestionBankSet {
 if(set.skill!=='Listening'||!set.sections)return set;
 const author=set.authoring?.test;
 if(!author)return set;
 if(validatePartPractice(author))return set;
 return {...set,sections:set.sections.map(s=>{
  if(s.audioRef)return s;
  const source=author.sections.find(x=>x.id===s.id);
  if(!source?.media_url)return s;
  const shared=author.sections.filter(x=>x.media_url===source.media_url).length>1;
  const range=author.partPractice?.audioRanges?.find(x=>x.partId===s.id);
  // Never play a whole shared recording from a single Part without explicit boundaries.
  if(shared&&(!range||range.start<0||range.end<=range.start))return s;
  return {...s,audioRef:source.media_url,...(range?{audioStart:range.start,audioEnd:range.end}:{}),...(source.transcript?{transcript:source.transcript}:{})};
 })};
}
export function hasListeningMedia(s:PracticeSection):boolean {
 if(!s.audioRef||!/^bandup-media:[\w-]{1,100}$/.test(s.audioRef))return false;
 return (s.audioStart===undefined&&s.audioEnd===undefined)||
  (typeof s.audioStart==='number'&&typeof s.audioEnd==='number'&&Number.isFinite(s.audioStart)&&Number.isFinite(s.audioEnd)&&s.audioStart>=0&&s.audioEnd>s.audioStart);
}
/** A Passage/Part filter must never select a full multi-section test. */
export function matchesPartFilter(item:{id:string;passages?:string[]},part:string):boolean {
 if(!part)return true;
 const target=resolveActivity(item.id);
 if(part==='Full test')return !!target&&!target.partId&&(item.passages?.length??0)>1;
 return item.passages?.length===1&&item.passages[0]===part;
}
export function estimatedListeningBand(correct:number):number {
 const thresholds:[number,number][]=[[39,9],[37,8.5],[35,8],[32,7.5],[30,7],[26,6.5],[23,6],[18,5.5],[16,5],[13,4.5],[10,4],[8,3.5],[6,3],[4,2.5],[3,2],[2,1.5],[1,1]];
 return thresholds.find(([n])=>correct>=n)?.[1]??0;
}
