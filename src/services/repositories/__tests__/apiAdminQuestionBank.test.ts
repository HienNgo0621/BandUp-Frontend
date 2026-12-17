import { describe, expect, it, vi } from 'vitest';
import { createApiTransport } from '../../http/apiTransport';
import { createApiRepositoryAccessFactory } from '../provider';
import { validateBankQuestion } from '../../domain/adminQuestionBankValidation';
import type { BankCommand } from '../../domain/adminQuestionBank';
import type { Principal, Result } from '../../domain/contracts';
import { createApiAdminQuestionBank } from '../apiAdminQuestionBank';
import { catalogueError, catalogueJson, cataloguePage, submittedAt } from '../../../test/practiceCatalogueFixtures';
import {
  bankGroupId, bankQuestionId, bankSectionDto, bankSectionId, bankSectionSummary, bankTestDto, bankTestId, bankTestSummary,
  secondBankGroupId, secondBankQuestionId, secondBankSectionId,
} from '../../../test/adminQuestionBankFixtures';

const test = '/admin/practice-tests', section = '/admin/practice-sections', group = '/admin/question-groups', question = '/admin/questions';
const note = { content:'One gap',questionData:{},answerData:{accepted:['shore']},explanation:null };
const gap = { questionType:'GAP_FILLING' as const, instruction:'Complete the gap' };
const tests = `${test}/${bankTestId}`, sections = `${section}/${bankSectionId}`, groups = `${group}/${bankGroupId}`, questions = `${question}/${bankQuestionId}`;
const coverImageUrl = 'https://assets.example.test/cover.webp';
const audioUrl = 'https://assets.example.test/section.mp3';
const questionContext = { sectionId:bankSectionId,questionType:'GAP_FILLING' as const,sharedOptions:null };

function transportSetup() {
  const fetch = vi.fn<(url:string,init:RequestInit)=>Promise<Response>>();
  const transport = createApiTransport({baseUrl:'/api/v1',fetch,timeoutMs:5000});
  if (!transport.ok) throw new Error(transport.error.message);
  return { fetch, transport:transport.value };
}
function setup() {
  const {fetch,transport} = transportSetup();
  const verify = vi.fn<() => Promise<Result<unknown>>>().mockResolvedValue({ok:true,value:undefined});
  return { fetch,verify,bank:createApiAdminQuestionBank(transport,verify) };
}

describe('Admin Question Bank API repository',()=>{
  it('uses supported list filters and lets Backend paginate and order the result',async()=>{
    const {fetch,bank}=setup();
    fetch.mockResolvedValueOnce(catalogueJson(cataloguePage([bankTestSummary],2,31)))
      .mockResolvedValueOnce(catalogueJson(cataloguePage([bankSectionSummary])));
    const query = {page:2,q:'Coast & bay',skill:'READING' as const,status:'DRAFT' as const,includeDeleted:true};
    expect(await bank.tests(query)).toMatchObject({ok:true,value:{items:[bankTestSummary],page:2,total:31}});
    expect(await bank.sections({...query,page:1,placement:'STANDALONE',practiceTestId:bankTestId})).toMatchObject({ok:true,value:{items:[bankSectionSummary]}});
    expect(fetch.mock.calls.map(([url])=>url)).toEqual([
      '/api/v1/admin/practice-tests?page=2&pageSize=20&q=Coast+%26+bay&skill=READING&status=DRAFT&includeDeleted=true',
      `/api/v1/admin/practice-sections?page=1&pageSize=20&q=Coast+%26+bay&skill=READING&status=DRAFT&includeDeleted=true&placement=STANDALONE&practiceTestId=${bankTestId}`,
    ]);
    expect(fetch.mock.calls.every(([,init])=>init.method==='GET'&&init.credentials==='include'&&init.cache==='no-store')).toBe(true);
  });

  it('maps detail readiness, ordering and private answers only on Admin endpoint responses',async()=>{
    const {fetch,bank}=setup();
    const unordered={...bankTestDto,sections:[{...bankTestDto.sections[0],id:secondBankSectionId,sectionOrder:2},...bankTestDto.sections]};
    fetch.mockResolvedValueOnce(catalogueJson(unordered)).mockResolvedValueOnce(catalogueJson(bankSectionDto));
    expect(await bank.test(bankTestId)).toMatchObject({ok:true,value:{
      sections:[{id:bankSectionId},{id:secondBankSectionId}],publishCheck:{ready:false},editMode:'FULL',
    }});
    expect(await bank.section(bankSectionId)).toMatchObject({ok:true,value:{groups:[{questions:[{answerData:{accepted:['shore']}}]}]}});
    expect(fetch.mock.calls.map(([url])=>url)).toEqual([`/api/v1${tests}`,`/api/v1${sections}`]);
  });

  const operations: { command:BankCommand; method:string; path:string; body?:unknown; response:'test'|'section'|'deleted' }[] = [
    {command:{action:'createTest',input:{title:'New Test',skill:'LISTENING',topic:null}},method:'POST',path:test,body:{title:'New Test',skill:'LISTENING',topic:null},response:'test'},
    {command:{action:'updateTest',id:bankTestId,input:{title:'Revised'}},method:'PATCH',path:tests,body:{title:'Revised'},response:'test'},
    {command:{action:'delete',kind:'test',id:bankTestId},method:'DELETE',path:tests,response:'deleted'},
    {command:{action:'status',kind:'test',id:bankTestId,status:'ACTIVE'},method:'PUT',path:`${tests}/status`,body:{status:'ACTIVE'},response:'test'},
    {command:{action:'status',kind:'test',id:bankTestId,status:'INACTIVE'},method:'PUT',path:`${tests}/status`,body:{status:'INACTIVE'},response:'test'},
    {command:{action:'sectionOrder',id:bankTestId,ids:[secondBankSectionId,bankSectionId]},method:'PUT',path:`${tests}/section-order`,body:{sectionIds:[secondBankSectionId,bankSectionId]},response:'test'},
    {command:{action:'restore',kind:'test',id:bankTestId},method:'POST',path:`${tests}/restore`,response:'test'},
    {command:{action:'cover',kind:'test',id:bankTestId,coverImageUrl},method:'PUT',path:`${tests}/cover`,body:{coverImageUrl},response:'test'},
    {command:{action:'createSection',input:{title:'New section',skill:'LISTENING',audioUrl}},method:'POST',path:section,body:{title:'New section',skill:'LISTENING',audioUrl},response:'section'},
    {command:{action:'updateSection',id:bankSectionId,input:{contentText:'New passage'}},method:'PATCH',path:sections,body:{contentText:'New passage'},response:'section'},
    {command:{action:'delete',kind:'section',id:bankSectionId},method:'DELETE',path:sections,response:'deleted'},
    {command:{action:'status',kind:'section',id:bankSectionId,status:'ACTIVE'},method:'PUT',path:`${sections}/status`,body:{status:'ACTIVE'},response:'section'},
    {command:{action:'placement',id:bankSectionId,practiceTestId:bankTestId},method:'PUT',path:`${sections}/placement`,body:{practiceTestId:bankTestId},response:'section'},
    {command:{action:'placement',id:bankSectionId,practiceTestId:null},method:'PUT',path:`${sections}/placement`,body:{practiceTestId:null},response:'section'},
    {command:{action:'groupOrder',id:bankSectionId,ids:[secondBankGroupId,bankGroupId]},method:'PUT',path:`${sections}/group-order`,body:{groupIds:[secondBankGroupId,bankGroupId]},response:'section'},
    {command:{action:'restore',kind:'section',id:bankSectionId},method:'POST',path:`${sections}/restore`,response:'section'},
    {command:{action:'cover',kind:'section',id:bankSectionId,coverImageUrl:null},method:'PUT',path:`${sections}/cover`,body:{coverImageUrl:null},response:'section'},
    {command:{action:'createGroup',id:bankSectionId,input:gap},method:'POST',path:`${sections}/groups`,body:gap,response:'section'},
    {command:{action:'updateGroup',id:bankGroupId,sectionId:bankSectionId,questionType:'GAP_FILLING',input:{instruction:'Revised instruction'}},method:'PATCH',path:groups,body:{instruction:'Revised instruction'},response:'section'},
    {command:{action:'deleteGroup',id:bankGroupId,sectionId:bankSectionId},method:'DELETE',path:groups,response:'section'},
    {command:{action:'questionOrder',id:bankGroupId,sectionId:bankSectionId,ids:[secondBankQuestionId,bankQuestionId]},method:'PUT',path:`${groups}/question-order`,body:{questionIds:[secondBankQuestionId,bankQuestionId]},response:'section'},
    {command:{action:'createQuestion',id:bankGroupId,...questionContext,input:note},method:'POST',path:`${groups}/questions`,body:note,response:'section'},
    {command:{action:'updateQuestion',id:bankQuestionId,...questionContext,input:note},method:'PATCH',path:questions,body:note,response:'section'},
    {command:{action:'deleteQuestion',id:bankQuestionId,sectionId:bankSectionId},method:'DELETE',path:questions,response:'section'},
  ];

  it.each(operations)('maps $method $path',async({command,method,path,body,response})=>{
    const { fetch,bank,verify }=setup();
    fetch.mockResolvedValueOnce(response==='deleted'?new Response(null,{status:204}):catalogueJson(response==='test'?bankTestDto:bankSectionDto,method==='POST'&&command.action!=='restore'?201:200));
    expect(await bank.mutate(command)).toMatchObject({ok:true,value:{kind:response}});
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url,init] = fetch.mock.calls[0];
    expect(url).toBe(`/api/v1${path}`);
    expect(init).toMatchObject({method,credentials:'include'});
    expect(init.body===undefined?undefined:JSON.parse(String(init.body))).toEqual(body);
    expect(verify).toHaveBeenCalledTimes(2);
  });

  it('blocks invalid UUIDs, order sets, sections, answer keys and unsupported workflows',async()=>{
    const {bank,fetch}=setup();
    expect(await bank.test('../users')).toMatchObject({ok:false,error:{code:'not-found'}});
    expect(await bank.mutate({action:'sectionOrder',id:bankTestId,ids:[bankSectionId,bankSectionId]})).toMatchObject({ok:false,error:{code:'validation'}});
    expect(await bank.mutate({action:'createSection',input:{title:'Has no recording',skill:'LISTENING'}})).toMatchObject({ok:false,error:{code:'validation'}});
    expect(await bank.mutate({action:'createGroup',id:bankSectionId,input:{questionType:'MAP_DIAGRAM',instruction:'Use a map'}})).toMatchObject({ok:false,error:{code:'validation'}});
    expect(validateBankQuestion('MULTIPLE_CHOICE_SINGLE',{...note,questionData:{options:[{key:'A',text:'One'},{key:'B',text:'Two'}]},answerData:{key:'C'}},null)).toBeTruthy();
    expect(validateBankQuestion('MULTIPLE_CHOICE_MULTIPLE',{...note,questionData:{options:[{key:'A',text:'One'},{key:'B',text:'Two'},{key:'C',text:'Three'}],selectCount:2},answerData:{keys:['A','C']}},null)).toBeUndefined();
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([401,403,404,409,422])('retains Backend status and field errors for HTTP %s',async status=>{
    const {fetch,bank}=setup();
    const error = {code:'BANK_ERROR',message:'Backend rejected this change',details:[{path:'sections.0',message:'Needs another group',code:'GROUP_HAS_NO_QUESTIONS'}]};
    fetch.mockResolvedValueOnce(catalogueJson({error},status));
    expect(await bank.mutate({action:'status',kind:'test',id:bankTestId,status:'ACTIVE'}))
      .toMatchObject({ok:false,error:{status,backend:error}});
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('blocks duplicate transactions and rejects an unverified response from a write',async()=>{
    const { fetch,bank,verify }=setup();
    let finish!: (value:Response)=>void;
    fetch.mockReturnValueOnce(new Promise(resolve=>{finish=resolve;}));
    const command:BankCommand={action:'createTest',input:{title:'New test',skill:'READING'}};
    const first = bank.mutate(command);
    expect(await bank.mutate(command)).toMatchObject({ok:false,error:{code:'not-ready'}});
    await vi.waitFor(()=>expect(fetch).toHaveBeenCalledTimes(1));
    verify.mockResolvedValueOnce({ok:false,error:{code:'forbidden',message:'Session changed',retryable:false}});
    finish(catalogueJson(bankTestDto,201));
    expect(await first).toMatchObject({ok:false,error:{code:'invalid-state'}});
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('restricts the provider to Admin and discards a response from a previous principal',async()=>{
    const {fetch,transport}=transportSetup();
    const factory=createApiRepositoryAccessFactory(transport);
    const student=factory(()=>({role:'student',userId:bankTestId})).adminQuestionBank!;
    expect(await student.section(bankSectionId)).toMatchObject({ok:false,error:{code:'forbidden'}});
    expect(fetch).not.toHaveBeenCalled();
    const admin:Principal={role:'admin',userId:bankTestId};
    let current=true, finish!:(response:Response)=>void;
    const bank=factory(()=>current?admin:null,()=>current).adminQuestionBank!;
    fetch.mockResolvedValueOnce(catalogueJson({ id:bankTestId,role:'ADMIN',email:'admin@example.test',status:'ACTIVE',displayName:null,avatarUrl:null,createdAt:submittedAt,updatedAt:submittedAt }))
      .mockReturnValueOnce(new Promise(resolve=>{finish=resolve;}));
    const pending=bank.section(bankSectionId);
    await vi.waitFor(()=>expect(fetch).toHaveBeenCalledTimes(2));
    current=false;
    finish(catalogueJson(bankSectionDto));
    expect(await pending).toMatchObject({ok:false,error:{code:'request-cancelled'}});
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('rejects malformed response IDs and preserves the distinction from a genuine empty page',async()=>{
    const {fetch,bank}=setup();
    fetch.mockResolvedValueOnce(catalogueJson({...bankSectionDto,id:secondBankSectionId}))
      .mockResolvedValueOnce(catalogueJson(cataloguePage([])))
      .mockResolvedValueOnce(catalogueError(404,'NOT_FOUND'));
    expect(await bank.section(bankSectionId)).toMatchObject({ok:false,error:{code:'invalid-response'}});
    expect(await bank.sections({page:1})).toMatchObject({ok:true,value:{total:0,items:[]}});
    expect(await bank.test(bankTestId)).toMatchObject({ok:false,error:{code:'not-found'}});
  });
});
