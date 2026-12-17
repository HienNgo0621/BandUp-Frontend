import { describe, expect, it, vi } from 'vitest';
import { createApiTransport } from '../../http/apiTransport';
import { createApiRepositoryAccessFactory } from '../provider';
import { createApiMediaUploads } from '../apiMediaUploads';
import { createApiAdminForum, createApiForum } from '../apiForum';
import { failure } from '../../domain/contracts';
import { catalogueError, catalogueJson, cataloguePage } from '../../../test/practiceCatalogueFixtures';
import { forumAuthorId, forumBankSection, forumComment, forumCommentId, forumPost, forumPostDetail, forumPostId, forumQuestionId, forumSectionId } from '../../../test/forumFixtures';

const verify=async()=>({ok:true as const,value:undefined});
const student={role:'student' as const,userId:forumAuthorId};
const root='/api/v1/forum/submissions';
const admin='/api/v1/admin/forum-sections';
const asset='https://assets.example.test/new.webp';
const signed='https://storage.example.test/new.webp?signature=fixture';
const png=new File(['file'],'new.webp',{type:'image/webp'});

function setup() {
  const fetch=vi.fn<(url:string,init:RequestInit)=>Promise<Response>>();
  const created=createApiTransport({baseUrl:'/api/v1',fetch,timeoutMs:1000});
  if (!created.ok) throw Error(created.error.message);
  return {fetch,transport:created.value};
}
function grant(expiresAt = new Date(Date.now()+60_000).toISOString(), headers = {'Content-Type':'image/webp'}) {
  return catalogueJson({uploadUrl:signed,method:'PUT',headers,url:asset,expiresAt});
}
function request(fetch:ReturnType<typeof setup>['fetch'], index:number, path:string, method:string, body?:unknown) {
  const [url,init]=fetch.mock.calls[index];
  expect(url).toBe(path);
  expect(init.method).toBe(method);
  expect(init.body).toBe(body===undefined?undefined:JSON.stringify(body));
}

describe('Admin presigned upload',()=>{
  it('validates, requests authorization, sends raw bytes without BandUp credentials and returns only the public URL',async()=>{
    const {fetch,transport}=setup();
    const storage=vi.fn<(url:string,init:RequestInit)=>Promise<Response>>().mockResolvedValue(new Response(null,{status:200}));
    const media=createApiMediaUploads(transport,verify,()=>true,storage);
    fetch.mockResolvedValueOnce(grant());
    expect(await media.upload('IMAGE',png)).toEqual({ok:true,value:asset});
    request(fetch,0,'/api/v1/admin/uploads','POST',{kind:'IMAGE',contentType:'image/webp',size:4});
    expect(storage).toHaveBeenCalledOnce();
    expect(storage.mock.calls[0][0]).toBe(signed);
    expect(storage.mock.calls[0][1]).toMatchObject({method:'PUT',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',body:png});
    expect([...new Headers(storage.mock.calls[0][1].headers)]).toEqual([['content-type','image/webp']]);
  });

  it('prevents unsupported formats, oversized files and untrusted authorization headers',async()=>{
    const {fetch,transport}=setup();
    const storage=vi.fn();
    const media=createApiMediaUploads(transport,verify,()=>true,storage);
    const invalid=new File(['file'],'fake.svg',{type:'image/svg+xml'});
    const large=new File([new Uint8Array(5*1024**2+1)],'huge.webp',{type:'image/webp'});
    expect(await media.upload('IMAGE',invalid)).toMatchObject({ok:false,error:{code:'validation'}});
    expect(await media.upload('IMAGE',large)).toMatchObject({ok:false,error:{code:'validation'}});
    expect(fetch).not.toHaveBeenCalled();
    fetch.mockResolvedValue(grant(undefined,{'Content-Type':'image/webp',...{Authorization:'fixture-do-not-forward'}}));
    expect(await media.upload('IMAGE',png)).toMatchObject({ok:false,error:{code:'invalid-response'}});
    expect(storage).not.toHaveBeenCalled();
  });

  it('rejects expired grants and does not retry an upload rejected by storage',async()=>{
    const {fetch,transport}=setup();
    const storage=vi.fn().mockResolvedValue(new Response(null,{status:403}));
    const media=createApiMediaUploads(transport,verify,()=>true,storage);
    fetch.mockResolvedValueOnce(grant('2020-01-01T00:00:00Z')).mockResolvedValueOnce(grant());
    expect(await media.upload('IMAGE',png)).toMatchObject({ok:false,error:{code:'request-timeout'}});
    expect(storage).not.toHaveBeenCalled();
    expect(await media.upload('IMAGE',png)).toMatchObject({ok:false,error:{code:'http-failed'}});
    expect(storage).toHaveBeenCalledOnce();
  });

  it('never returns an attachable URL after account switch and stops when a dialog closes',async()=>{
    const {fetch,transport}=setup();
    let current=true;
    const storage=vi.fn().mockImplementation(async()=>{current=false;return new Response(null,{status:200});});
    const media=createApiMediaUploads(transport,verify,()=>current,storage);
    fetch.mockResolvedValueOnce(grant()).mockResolvedValueOnce(grant());
    expect(await media.upload('IMAGE',png)).toMatchObject({ok:false,error:{code:'request-cancelled'}});
    current=true;
    const stop=new AbortController();
    storage.mockImplementationOnce(()=>new Promise(()=>{}));
    const pending=media.upload('IMAGE',png,stop.signal);
    await vi.waitFor(()=>expect(storage).toHaveBeenCalledTimes(2));
    stop.abort();
    expect(await pending).toMatchObject({ok:false,error:{code:'request-cancelled'}});
  });
});

describe('Forum API',()=>{
  it('uses approved filters and strips viewer data from guest responses',async()=>{
    const {fetch,transport}=setup();
    const api=createApiForum(transport,()=>null,verify);
    fetch.mockResolvedValue(catalogueJson(cataloguePage([{...forumPost,myVote:true}])));
    expect(await api.posts({page:3,skill:'WRITING',part:2,sort:'top'})).toMatchObject({ok:true,value:{items:[{id:forumPostId,viewerLiked:false,title:'Community transport'}]}});
    request(fetch,0,`${root}?page=3&pageSize=12&skill=WRITING&part=2&sort=top`,'GET');
    expect(fetch.mock.calls[0][1].credentials).toBe('omit');
    expect(await api.reply(forumPostId,'reply',null)).toMatchObject({ok:false,error:{code:'forbidden'}});
    expect(fetch).toHaveBeenCalledOnce();
  });

  it('reads owned private submissions and rejects another account and private public-list content',async()=>{
    const {fetch,transport}=setup();
    const privateDto={...forumPost,visibility:'PRIVATE'};
    fetch.mockResolvedValueOnce(catalogueJson(cataloguePage([privateDto])))
      .mockResolvedValueOnce(catalogueJson(cataloguePage([privateDto])))
      .mockResolvedValueOnce(catalogueJson({...forumPostDetail,visibility:'PRIVATE'}));
    const api=createApiForum(transport,()=>student,verify);
    const guest=createApiForum(transport,()=>null,verify);
    expect(await api.posts({page:1,mine:true})).toMatchObject({ok:true,value:{items:[{apiPrivate:true,authorId:forumAuthorId}]}});
    request(fetch,0,'/api/v1/forum/me/submissions?page=1&pageSize=12','GET');
    expect(await guest.posts({page:1})).toMatchObject({ok:false,error:{code:'invalid-response'}});
    expect(await guest.detail(forumPostId)).toMatchObject({ok:false,error:{code:'not-found'}});
  });

  it('projects authoritative comment, reply and vote data and does not send a write after identity verification fails',async()=>{
    const {fetch,transport}=setup();
    const api=createApiForum(transport,()=>student,verify);
    const other=createApiForum(transport,()=>student,async()=>failure('invalid-state','Account changed.'));
    fetch.mockResolvedValueOnce(catalogueJson({items:[forumComment]}))
      .mockResolvedValueOnce(catalogueJson(forumComment,201))
      .mockResolvedValueOnce(catalogueJson({upvotes:2,myVote:true}))
      .mockResolvedValueOnce(catalogueJson({upvotes:1,myVote:false}));
    expect(await api.comments(forumPostId)).toMatchObject({ok:true,value:[{body:'Fixture feedback'}]});
    expect(await api.reply(forumPostId,'  Reply  ',forumCommentId)).toMatchObject({ok:true});
    request(fetch,1,`${root}/${forumPostId}/comments`,'POST',{content:'Reply',parentId:forumCommentId});
    expect(await api.vote(forumPostId,true)).toEqual({ok:true,value:{upvotes:2,myVote:true}});
    request(fetch,2,`${root}/${forumPostId}/vote`,'PUT');
    expect(await api.voteComment(forumCommentId,false)).toMatchObject({ok:true});
    request(fetch,3,`/api/v1/forum/comments/${forumCommentId}/vote`,'DELETE');
    expect(await other.reply(forumPostId,'Reply',null)).toMatchObject({ok:false,error:{code:'invalid-state'}});
    expect(fetch).toHaveBeenCalledTimes(4);
  });
});

describe('Admin Writing and Speaking sections',()=>{
  it('uses the Admin guard for data and changes',async()=>{
    const {fetch,transport}=setup();
    const bank=createApiRepositoryAccessFactory(transport)(()=>student).adminForum!;
    expect(await bank.list({page:1})).toMatchObject({ok:false,error:{code:'forbidden'}});
    expect(await bank.get(forumSectionId)).toMatchObject({ok:false,error:{code:'forbidden'}});
    expect(fetch).not.toHaveBeenCalled();
  });

  it('validates section fields, maps CRUD and status and surfaces a Backend conflict',async()=>{
    const {fetch,transport}=setup();
    const bank=createApiAdminForum(transport,verify);
    const input={title:'Community transport',skill:'WRITING' as const,part:2,category:'DISCUSSION',coverImageUrl:null};
    fetch.mockResolvedValueOnce(catalogueJson(forumBankSection,201)).mockResolvedValueOnce(catalogueJson({...forumBankSection,title:'Replacement'}))
      .mockResolvedValueOnce(catalogueJson({...forumBankSection,status:'ACTIVE'})).mockResolvedValueOnce(catalogueError(409,'CONFLICT'))
      .mockResolvedValueOnce(new Response(null,{status:204}));
    expect(await bank.save({...input,part:1})).toMatchObject({ok:false,error:{code:'validation'}});
    const created=await bank.save(input);
    if (!created.ok) throw Error(created.error.message);
    request(fetch,0,admin,'POST',input);
    expect(await bank.save({...input,title:'Replacement'},created.value)).toMatchObject({ok:true,value:{title:'Replacement'}});
    request(fetch,1,`${admin}/${forumSectionId}`,'PATCH',{title:'Replacement'});
    expect(await bank.status(created.value,'ACTIVE')).toMatchObject({ok:true,value:{status:'ACTIVE'}});
    request(fetch,2,`${admin}/${forumSectionId}/status`,'PUT',{status:'ACTIVE'});
    expect(await bank.remove(created.value)).toMatchObject({ok:false,error:{code:'conflict',status:409}});
    expect(await bank.remove(created.value)).toMatchObject({ok:true});
    request(fetch,4,`${admin}/${forumSectionId}`,'DELETE');
  });

  it('writes questions and requires an exact order',async()=>{
    const {fetch,transport}=setup();
    const bank=createApiAdminForum(transport,verify);
    fetch.mockImplementation(async()=>catalogueJson(forumBankSection));
    const current=await bank.get(forumSectionId);
    if (!current.ok) throw Error(current.error.message);
    const {value}=current;
    expect(await bank.saveQuestion(value,{content:'Additional'},undefined)).toMatchObject({ok:false,error:{code:'validation'}});
    expect(await bank.saveQuestion({...value,questions:[]},{content:'New'},undefined)).toMatchObject({ok:true});
    request(fetch,1,`${admin}/${forumSectionId}/questions`,'POST',{content:'New'});
    expect(await bank.saveQuestion(value,{content:'Edit'},forumQuestionId)).toMatchObject({ok:true});
    request(fetch,2,`/api/v1/admin/forum-questions/${forumQuestionId}`,'PATCH',{content:'Edit'});
    expect(await bank.order(value,[forumQuestionId,forumQuestionId])).toMatchObject({ok:false,error:{code:'validation'}});
    expect(await bank.order(value,[forumQuestionId])).toMatchObject({ok:true});
    request(fetch,3,`${admin}/${forumSectionId}/question-order`,'PUT',{questionIds:[forumQuestionId]});
    expect(await bank.removeQuestion(value,forumQuestionId)).toMatchObject({ok:true});
    request(fetch,4,`/api/v1/admin/forum-questions/${forumQuestionId}`,'DELETE');
  });
});
