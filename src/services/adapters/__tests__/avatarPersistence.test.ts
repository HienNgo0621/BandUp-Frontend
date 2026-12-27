import {afterEach,describe,expect,it,vi} from 'vitest';
import {accountAdapter,mapAccount} from '../accountAdapter';
import {createApiAuthService} from '../../auth/apiAuthService';
import type {HttpRequest,HttpTransport} from '../../http/httpTransport';
import type {Result} from '../../domain/contracts';
import type {User} from '../../../types/user';

const id='00000000-0000-4000-8000-000000000001';
const avatar='https://media.example.com/avatars/photo.webp';
const base={id,email:'student@example.com',role:'STUDENT',status:'ACTIVE',displayName:'Student',teacherStatus:null,verified:false,createdAt:'2026-12-27T00:00:00Z',updatedAt:'2026-12-27T00:00:00Z'};
afterEach(()=>vi.unstubAllGlobals());

describe('API avatar persistence',()=>{
 it('maps saved avatar on initial session, login and display name refresh to the UI photo field',async()=>{
  const transport:HttpTransport={async request<T>(r:HttpRequest<T>):Promise<Result<T>>{
   return r.decode({...base,avatarUrl:avatar});
  }};
  const auth=createApiAuthService(transport);
  expect(await auth.login('student@example.com','password')).toMatchObject({ok:true,value:{id}});
  expect(await auth.me()).toMatchObject({ok:true,value:{profile:{avatarUrl:avatar,avatarDataUrl:avatar}}});
  expect(await auth.updateDisplayName('New name')).toMatchObject({ok:true,value:{profile:{avatarUrl:avatar,avatarDataUrl:avatar}}});
 });
 it('uploads, persists the server URL, restores it after a new login and clears it when removed',async()=>{
  let stored:string|null=null;
  const seen:HttpRequest<unknown>[]=[];
  const transport:HttpTransport={async request<T>(r:HttpRequest<T>):Promise<Result<T>>{
   seen.push(r);
   if(r.path.endsWith('/avatar-upload'))return r.decode({url:avatar,uploadUrl:'https://storage.example.com/put',method:'PUT',headers:{'Content-Type':'image/webp'},expiresAt:new Date(Date.now()+60_000).toISOString()});
   if(r.method==='PATCH')stored=(r.body as {avatarUrl?:string|null}).avatarUrl??null;
   return r.decode({...base,avatarUrl:stored});
  }};
  const upload=vi.fn(async()=>new Response(null,{status:200}));
  vi.stubGlobal('fetch',upload);
  const onProfile=vi.fn<(profile:User)=>void>();
  const auth=createApiAuthService(transport);
  const adapter=accountAdapter(transport,()=>({userId:id,role:'student'}),()=>auth.me(),onProfile);
  expect(await adapter.update({name:'Student',avatarDataUrl:'data:image/webp;base64,YQ=='})).toMatchObject({ok:true,value:{profile:{avatarUrl:avatar,avatarDataUrl:avatar}}});
  expect(upload).toHaveBeenCalledTimes(1);
  expect(seen.find(r=>r.method==='PATCH')?.body).toEqual({displayName:'Student',avatarUrl:avatar});
  expect(onProfile).toHaveBeenCalledWith(expect.objectContaining({profile:expect.objectContaining({avatarDataUrl:avatar,avatarUrl:avatar})}));
  const newSession=createApiAuthService(transport);
  await newSession.login('student@example.com','password');
  expect(await newSession.me()).toMatchObject({ok:true,value:{profile:{avatarUrl:avatar,avatarDataUrl:avatar}}});
  expect(await adapter.update({name:'Student',avatarDataUrl:null})).toMatchObject({ok:true,value:{profile:{avatarUrl:null,avatarDataUrl:undefined}}});
  expect(await newSession.me()).toMatchObject({ok:true,value:{profile:{avatarUrl:null,avatarDataUrl:undefined}}});
 });
 it('rejects unsafe remote avatar sources without replacing them with mock photos',()=>{
  expect(mapAccount({...base,avatarUrl:'javascript:alert(1)'}).profile).toMatchObject({avatarUrl:null,avatarDataUrl:undefined});
  expect(mapAccount({...base,avatarUrl:null}).profile).toMatchObject({avatarUrl:null,avatarDataUrl:undefined});
 });
});
