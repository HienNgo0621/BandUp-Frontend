import {useSyncExternalStore} from 'react';
import {helpArticles,type HelpArticle,type HelpCategory} from './helpContent';
import type {User} from '../types/user';
export const HELP_CATEGORIES:HelpCategory[]=['General','Getting started','Practice & exams','Feedback & grading','Account'];
export type SavedHelpArticle=HelpArticle&{id:string};
const key='bandup:help-articles:v1',event='bandup:help-change';
const defaults:SavedHelpArticle[]=helpArticles.map((a,i)=>({...a,id:'default-'+i}));
let previous:string|null|undefined,cache=defaults;
export function readHelp():SavedHelpArticle[]{
 try{const raw=localStorage.getItem(key);if(raw===previous)return cache;previous=raw;
 if(raw===null){cache=defaults;return cache;}const data:unknown=JSON.parse(raw);
 if(Array.isArray(data)&&data.every(a=>a&&typeof a.id==='string'&&HELP_CATEGORIES.includes(a.category)&&typeof a.question==='string'&&typeof a.answer==='string')&&new Set(data.map(a=>a.id)).size===data.length){cache=data;return cache;}
 cache=defaults;}catch{cache=defaults;}return cache;
}
function subscribe(onChange:()=>void){window.addEventListener(event,onChange);window.addEventListener('storage',onChange);return()=>{window.removeEventListener(event,onChange);window.removeEventListener('storage',onChange);};}
export const useHelpArticles=()=>useSyncExternalStore(subscribe,readHelp,()=>defaults);
export function saveHelp(user:User|null|undefined,change:{kind:'save';article:SavedHelpArticle}|{kind:'delete';id:string},expected:SavedHelpArticle[]):string|null{
 if(user?.role!=='admin'||user.status!=='active')return 'Only active administrators can manage articles.';
 const now=readHelp();if(now!==expected)return 'Articles changed. Close and reopen the editor.';
 let next:SavedHelpArticle[];
 if(change.kind==='delete'){if(!now.some(a=>a.id===change.id))return 'Article not found.';next=now.filter(a=>a.id!==change.id);}
 else{const a={...change.article,question:change.article.question.trim(),answer:change.article.answer.trim()};if(!a.question||!a.answer||a.question.length>180||a.answer.length>6000||!HELP_CATEGORIES.includes(a.category))return 'Enter a valid question, category and answer.';if(now.some(x=>x.id!==a.id&&x.question.toLowerCase()===a.question.toLowerCase()))return 'This question already exists.';next=now.some(x=>x.id===a.id)?now.map(x=>x.id===a.id?a:x):[...now,a];}
 try{localStorage.setItem(key,JSON.stringify(next));window.dispatchEvent(new Event(event));return null;}catch{return 'Unable to save articles in this browser.';}
}
