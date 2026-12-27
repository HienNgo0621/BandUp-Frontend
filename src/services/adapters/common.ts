import { failure, type Result } from '../domain/contracts';
import type { JsonValue } from '../../types/common';
import type { HttpTransport } from '../http/httpTransport';
// PR12 is part of the 27 Dec backend contract. Explicit false is a deployment rollback switch.
export const pr12 = import.meta.env.VITE_BANDUP_BE_PR12 !== 'false';
export const ok = <T>(value:T):Result<T> => ({ok:true,value});
export const unavailable = (feature:string) => failure('unsupported',`${feature} is not available from the current backend.`);
export const pending = (feature:string) => failure('unsupported',`${feature} requires backend PR #12 deployment.`);
export const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
export function obj(v:unknown):Record<string,unknown>{if(!v||typeof v!=='object'||Array.isArray(v))throw Error('Expected object');return v as Record<string,unknown>;}
export function str(v:unknown):string{if(typeof v!=='string')throw Error('Expected string');return v;}
export function id(v:unknown):string{const s=str(v);if(!uuid.test(s))throw Error('Invalid UUID');return s;}
export function num(v:unknown):number{if(typeof v!=='number'||!Number.isFinite(v))throw Error('Invalid number');return v;}
export function nat(v:unknown):number{const n=num(v);if(!Number.isSafeInteger(n)||n<0)throw Error('Invalid count');return n;}
export function bool(v:unknown):boolean{if(typeof v!=='boolean')throw Error('Invalid boolean');return v;}
export function date(v:unknown):number{const n=Date.parse(str(v));if(!Number.isFinite(n))throw Error('Invalid date');return n;}
export function array<T>(v:unknown,fn:(item:unknown)=>T):T[]{if(!Array.isArray(v))throw Error('Expected list');return v.map(fn);}
export function remote(v:unknown):string|undefined{if(typeof v!=='string')return;try{const u=new URL(v);if(u.protocol==='https:'&&!u.username&&!u.password)return u.href.replace(/'/g,'%27');}catch{/* no URL */}}
/** Normalize the persisted BE avatar for both the legacy UI field and API consumers. */
export function apiAvatarProfile(value:unknown){const url=remote(value);return{avatarUrl:url??null,avatarDataUrl:url};}
export function decode<T>(fn:(v:unknown)=>T){return(v:unknown):Result<T>=>{try{return ok(fn(v));}catch{return failure('invalid-response','The backend response does not match the expected contract.');}};}
export const noContent=decode(v=>{if(v!==undefined)throw Error('Expected 204');});
export type Page<T>={items:T[];page:number;pageSize:number;total:number};
export function page<T>(v:unknown,fn:(item:unknown)=>T):Page<T>{const x=obj(v);const p=nat(x.page),s=nat(x.pageSize),total=nat(x.total),items=array(x.items,fn);if(p<1||s<1||s>100||items.length>s||items.length>total)throw Error('Invalid pagination');return{items,page:p,pageSize:s,total};}
/** Never silently filter a partial page. Refuse changing/oversized collections. */
export async function allPages<T>(get:(page:number)=>Promise<Result<Page<T>>>):Promise<Result<T[]>>{
 const items:T[]=[];let total:number|undefined;let size:number|undefined;
 for(let p=1;p<=500;p++){const r=await get(p);if(!r.ok)return r;const x=r.value;if(x.page!==p||x.pageSize<1||x.pageSize>100||x.items.length>x.pageSize||(total!==undefined&&x.total!==total)||(size!==undefined&&size!==x.pageSize))return failure('invalid-state','The list changed while loading. Refresh and try again.',true);total=x.total;size=x.pageSize;items.push(...x.items);if(items.length===total)return ok(items);if(items.length>total||!x.items.length||x.items.length!==x.pageSize)return failure('invalid-response','Incomplete backend page.');}
 return failure('unsupported','This list is too large for local filtering. Use server pagination.');
}
export function uniqueById<T extends {id:string}>(rows:T[]):T[]{return [...new Map(rows.map(x=>[x.id,x])).values()];}
export async function pool<T,U>(rows:T[],fn:(row:T,i:number)=>Promise<Result<U>>,limit=4):Promise<Result<U[]>>{
 const out:U[]=[];let next=0;let bad:Result<never>|undefined;await Promise.all(Array.from({length:Math.min(limit,rows.length)},async()=>{while(!bad){const i=next++;if(i>=rows.length)return;try{const r=await fn(rows[i],i);if(!r.ok){bad=r;return;}out[i]=r.value;}catch{bad=failure('network-failed','A related request failed. Try again.',true);}}}));return bad??ok(out);
}
export function uploadTicket(v:unknown){const x=obj(v),url=remote(x.uploadUrl),expiresAt=date(x.expiresAt);if(!url||x.method!=='PUT'||expiresAt<=Date.now())throw Error('Invalid upload');const headers=Object.fromEntries(Object.entries(obj(x.headers)).map(([k,v])=>{if(/^(authorization|cookie2?|proxy-.*|sec-.*|host|origin|referer|content-length|connection)$/i.test(k))throw Error('Forbidden upload header');return[k,str(v)];}));return{url,headers,expiresAt};}
export async function putMedia(ticket:ReturnType<typeof uploadTicket>,file:Blob):Promise<Result<void>>{if(ticket.expiresAt<=Date.now())return failure('validation','Upload URL expired.');try{const r=await fetch(ticket.url,{method:'PUT',headers:ticket.headers,body:file,credentials:'omit',redirect:'error',signal:AbortSignal.timeout(70_000)});return r.ok?ok(undefined):failure('http-failed','Media upload failed.',true);}catch{return failure('network-failed','Media upload could not be completed.',true);}}
export const readPage=<T>(transport:HttpTransport,path:string,parse:(v:unknown)=>T,omitCredentials=false)=>allPages(p=>transport.request({path:`${path}${path.includes('?')?'&':'?'}page=${p}&pageSize=100`,omitCredentials,decode:decode(v=>page(v,parse))}));
export function bodyLimit(body:JsonValue){return new TextEncoder().encode(JSON.stringify(body)).length<=1024*1024;}
