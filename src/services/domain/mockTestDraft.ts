import {SKILLS,type AuthorSkill} from './questionAuthoring';
export interface MockTestComponent { skill:AuthorSkill; setId:string; minutes:number|null }
export interface MockTestDraft { id:string; title:string; components:MockTestComponent[] }
export interface MockTestDefinition { components:MockTestComponent[]; audit:{actorId:string;at:number}[] }
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const exact=(v:Record<string,unknown>,keys:string[])=>Object.keys(v).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(v,k));
const id=(v:unknown):v is string=>typeof v==='string'&&v.trim().length>0&&v.length<=100;
function components(v:unknown):v is MockTestComponent[]{return Array.isArray(v)&&v.length<=4&&v.every(x=>record(x)&&exact(x,['skill','setId','minutes'])&&SKILLS.some(s=>s===x.skill)&&id(x.setId)&&(x.minutes===null||(typeof x.minutes==='number'&&Number.isSafeInteger(x.minutes)&&x.minutes>0&&x.minutes<=300)))&&new Set(v.map(x=>x.skill)).size===v.length&&new Set(v.map(x=>x.setId)).size===v.length;}
export function isMockTestDraft(v:unknown):v is MockTestDraft{return record(v)&&exact(v,['id','title','components'])&&id(v.id)&&typeof v.title==='string'&&v.title.trim().length>0&&v.title.length<=300&&components(v.components);}
export function isMockTestDefinition(v:unknown):v is MockTestDefinition{return record(v)&&exact(v,['components','audit'])&&components(v.components)&&Array.isArray(v.audit)&&v.audit.length<=2000&&v.audit.every(a=>record(a)&&exact(a,['actorId','at'])&&id(a.actorId)&&typeof a.at==='number'&&Number.isSafeInteger(a.at)&&a.at>=0);}
export const skillTitle=(s:AuthorSkill)=>s[0]+s.slice(1).toLowerCase();
