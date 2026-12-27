import { ROLE_LABELS } from '../../data/navigation';
import type { User } from '../../types/user';
import type { AccountView, DomainRepositories, Principal, Result } from '../domain/contracts';
import { failure } from '../domain/contracts';
import type { HttpTransport } from '../http/httpTransport';
import { date, decode, id, obj, ok, pending, pr12, putMedia, readPage, remote, str, unavailable, uploadTicket } from './common';
export function mapAccount(v:unknown):AccountView{
 const x=obj(v);const roles={STUDENT:'student',TEACHER:'teacher',ADMIN:'admin'} as const;const role=roles[str(x.role) as keyof typeof roles];if(!role||!['ACTIVE','DEACTIVATED'].includes(str(x.status)))throw Error('Invalid account');const createdAt=date(x.createdAt);const email=str(x.email);return{id:id(x.id),role,status:x.status==='ACTIVE'?'active':'blocked',name:typeof x.displayName==='string'&&x.displayName.trim()?x.displayName:email,email,teacherStatus:['NONE','PENDING','APPROVED','REJECTED'].includes(String(x.teacherStatus))?x.teacherStatus as User['teacherStatus']:x.teacherStatus===null?null:undefined,verified:x.verified===true,label:ROLE_LABELS[role],createdAt,...(x.updatedAt!==undefined?{updatedAt:date(x.updatedAt)}:{}),profile:{joinedAt:createdAt,avatarDataUrl:remote(x.avatarUrl)}};
}
export function accountAdapter(transport:HttpTransport,principal:()=>Principal|null,me:()=>Promise<Result<User>>,onProfile?:(profile:User)=>void){
 const manage=async():Promise<Result<AccountView[]>>=>{if(principal()?.role!=='admin')return failure('forbidden','Admin access required.');if(!pr12)return pending('User management');return readPage(transport,'/admin/users',mapAccount);};
 async function update(input:Parameters<DomainRepositories['users']['updateProfile']>[0]):Promise<Result<AccountView>>{
  const user=principal();if(!user)return failure('unauthenticated','Sign in first.');const name=input.name.trim();if(!name||name.length>100)return failure('validation','Enter a display name (1–100 characters).');if(input.professionalProfile)return unavailable('Teacher professional profile');let avatarUrl:string|null|undefined;
  if(input.avatarDataUrl!==undefined){if(!pr12)return pending('Avatar editing');if(input.avatarDataUrl===null)avatarUrl=null;else{
   const match=/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(input.avatarDataUrl);if(!match)return failure('validation','Select a JPG, PNG or WebP avatar.');let blob:Blob;try{const bytes=Uint8Array.from(atob(match[2]),x=>x.charCodeAt(0));blob=new Blob([bytes],{type:match[1]});}catch{return failure('validation','Invalid avatar.');}if(blob.size<1||blob.size>2*1024*1024)return failure('validation','Avatar must be at most 2 MB.');
   const r=await transport.request({path:'/users/me/avatar-upload',method:'POST',body:{contentType:blob.type,size:blob.size},decode:decode(v=>{const x=obj(v);const publicUrl=remote(x.url);if(!publicUrl)throw Error();return{...uploadTicket(v),publicUrl};})});if(!r.ok)return r;const uploaded=await putMedia(r.value,blob);if(!uploaded.ok)return uploaded;avatarUrl=r.value.publicUrl;
  }}
  const r=await transport.request({path:'/users/me',method:'PATCH',body:{displayName:name,...(avatarUrl!==undefined?{avatarUrl}:{})},decode:decode(mapAccount)});if(r.ok){if(r.value.id!==user.userId||principal()?.userId!==user.userId)return failure('invalid-state','Account changed; reload.');onProfile?.({...r.value,profile:{...r.value.profile,avatarUrl:r.value.profile?.avatarDataUrl??null}}); }return r;
 }
 async function status(userId:string,status:'active'|'blocked'):Promise<Result<AccountView>>{if(principal()?.role!=='admin')return failure('forbidden','Admin access required.');if(!pr12)return pending('User status');if(!/^[\da-f-]{36}$/i.test(userId))return failure('validation','Invalid account ID.');const r=await transport.request({path:`/admin/users/${userId}/status`,method:'PUT',body:{status:status==='active'?'ACTIVE':'DEACTIVATED'},decode:decode(mapAccount)});return r.ok&&r.value.id!==userId?failure('invalid-response','Wrong account returned.'):r;}
 return{me:async():Promise<Result<AccountView>>=>{const r=await me();if(!r.ok)return r;return ok({...r.value,profile:{...r.value.profile,avatarDataUrl:remote(r.value.profile?.avatarUrl)??r.value.profile?.avatarDataUrl}});},manage,update,status};
}
