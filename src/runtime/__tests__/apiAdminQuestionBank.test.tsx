import { act, cleanup, configure, fireEvent, getConfig, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../App';
import { router } from '../../app/router';
import { catalogueJson, cataloguePage, submittedAt } from '../../test/practiceCatalogueFixtures';
import {
  bankGroupDto, bankGroupId, bankQuestionDto, bankQuestionId, bankSectionDto, bankSectionId, bankSectionSummary,
  bankTestDto, bankTestId, bankTestSummary, secondBankGroupId, secondBankSectionId,
} from '../../test/adminQuestionBankFixtures';

const route = '/workspace/admin/question-bank';
const adminId = '4de36afa-f235-4463-8ae6-f26baf813a74';
const me = '/api/v1/users/me';
const tests = '/api/v1/admin/practice-tests', sections = '/api/v1/admin/practice-sections';
const testDetail = `${tests}/${bankTestId}`, sectionDetail = `${sections}/${bankSectionId}`;
const defaultTimeout = getConfig().asyncUtilTimeout;
const fetchApi = vi.fn<(url:string,init:RequestInit)=>Promise<Response>>();
const calls = (path:string,method='GET')=>fetchApi.mock.calls.filter(([url,init])=>url.split('?')[0]===path&&init.method===method);
const body = (path:string,method:string)=>calls(path,method).map(([,init])=>JSON.parse(String(init.body)));

function profile(role='ADMIN') {
  return catalogueJson({id:adminId,role,status:'ACTIVE',email:'admin@example.test',displayName:null,avatarUrl:null,createdAt:submittedAt,updatedAt:submittedAt});
}
function backend(handler:(url:URL,init:RequestInit)=>Response|Promise<Response>,role='ADMIN') {
  fetchApi.mockImplementation(async(path,init)=>{
    if(path===me) return profile(role);
    return handler(new URL(path,'https://frontend.example.test'),init);
  });
}
async function start(path=route) {
  await router.navigate(path);
  return render(<App/>);
}
function deferred() {
  let resolve!:(result:Response)=>void;
  const promise = new Promise<Response>(done=>{resolve=done;});
  return {promise,resolve};
}
async function confirm() {
  const dialog = await screen.findByRole('dialog');
  fireEvent.click(within(dialog).getByRole('button',{name:'Confirm'}));
}

beforeEach(()=>{
  configure({asyncUtilTimeout:5000});
  vi.stubEnv('MODE','api');
  vi.stubEnv('VITE_API_BASE_URL','/api/v1');
  vi.stubGlobal('Request',class extends Request {
    constructor(input:RequestInfo|URL,init?:RequestInit){super(input,{...init,signal:undefined});}
  });
  vi.stubGlobal('fetch',fetchApi);
  fetchApi.mockReset();
});
afterEach(()=>{
  cleanup();
  configure({asyncUtilTimeout:defaultTimeout});
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('Admin Question Bank through workspace routes',()=>{
  it('prevents Students from loading Admin inventory or question answers',async()=>{
    backend(url=>{
      if(url.pathname==='/api/v1/practice/attempts') return catalogueJson(cataloguePage([]));
      throw new Error('No Admin request allowed');
    },'STUDENT');
    await start(`${route}?section=${bankSectionId}`);
    await waitFor(()=>expect(router.state.location.pathname).toBe('/workspace/student'));
    expect(await screen.findByRole('heading',{name:/Welcome back|Your learning/})).toBeVisible();
    expect(calls(sectionDetail)).toHaveLength(0);
    expect(calls(tests)).toHaveLength(0);
    expect(screen.queryByText(/shore/i)).toBeNull();
  });

  it('paginates, sends server filters and shows section placement and genuine empty results',async()=>{
    backend(url=>{
      if(url.pathname===tests) {
        const page=Number(url.searchParams.get('page'));
        return catalogueJson(cataloguePage([bankTestSummary],page,21));
      }
      if(url.pathname===sections) return catalogueJson(cataloguePage([]));
      throw new Error('Unexpected endpoint');
    });
    await start();
    expect(await screen.findByRole('button',{name:'Open Backend Reading test'})).toBeVisible();
    fireEvent.click(screen.getByRole('button',{name:'Next page'}));
    expect(await screen.findByText('Page 2 of 2')).toBeVisible();
    fireEvent.change(screen.getByLabelText('Skill'),{target:{value:'READING'}});
    fireEvent.change(screen.getByLabelText('Status'),{target:{value:'DRAFT'}});
    fireEvent.change(screen.getByRole('searchbox'),{target:{value:'Coast'}});
    fireEvent.click(screen.getByLabelText('Include deleted'));
    await waitFor(()=>expect(fetchApi.mock.calls.some(([url])=>url===`${tests}?page=1&pageSize=20&q=Coast&skill=READING&status=DRAFT&includeDeleted=true`)).toBe(true));
    fireEvent.click(screen.getByRole('button',{name:'Sections'}));
    expect(await screen.findByText('No matching sections.')).toBeVisible();
    fireEvent.change(screen.getByLabelText('Placement'),{target:{value:'STANDALONE'}});
    await waitFor(()=>expect(fetchApi.mock.calls.some(([url])=>url.startsWith(sections)&&url.endsWith('placement=STANDALONE'))).toBe(true));
    expect(screen.queryByText('Backend Reading test')).toBeNull();
  });

  it('creates a test once, opens the Backend ID, and reloads after a metadata edit',async()=>{
    let item = bankTestDto;
    const write = deferred();
    backend((url,init)=>{
      if (url.pathname===tests) return init.method==='POST'?write.promise:catalogueJson(cataloguePage([]));
      if (url.pathname===testDetail) {
        if(init.method==='PATCH') item={...item,title:'Renamed after save'};
        return catalogueJson(item);
      }
      throw new Error('Unexpected endpoint');
    });
    await start();
    fireEvent.click(await screen.findByRole('button',{name:'+ Create test'}));
    const create = await screen.findByRole('region',{name:'Create test'});
    expect(create.closest('.qb-editor')).toBeInTheDocument();
    fireEvent.change(within(create).getByLabelText('Test title'),{target:{value:'Backend Reading test'}});
    const save=within(create).getByRole('button',{name:'Create test'});
    fireEvent.click(save);
    fireEvent.click(save);
    await waitFor(()=>expect(calls(tests,'POST')).toHaveLength(1));
    expect(screen.queryByText('Question Bank changes saved.')).toBeNull();
    await act(async()=>{write.resolve(catalogueJson(bankTestDto,201));});
    expect(await screen.findByRole('heading',{name:'Backend Reading test'})).toBeVisible();
    expect(router.state.location.search).toContain(bankTestId);
    fireEvent.click(screen.getByRole('button',{name:'Edit details'}));
    const edit=await screen.findByRole('dialog');
    expect(within(edit).getByLabelText('Skill')).toBeDisabled();
    fireEvent.change(within(edit).getByLabelText('Test title'),{target:{value:'Renamed after save'}});
    fireEvent.click(within(edit).getByRole('button',{name:'Save changes'}));
    expect(await screen.findByRole('heading',{name:'Renamed after save'})).toBeVisible();
    expect(body(testDetail,'PATCH')).toEqual([{title:'Renamed after save'}]);
    expect(calls(testDetail)).toHaveLength(2);
  });

  it('attaches a section and sends the complete new section order',async()=>{
    const appended = {id:secondBankSectionId,title:'Second passage',status:'DRAFT',sectionOrder:2,units:0};
    let item = bankTestDto;
    backend((url,init)=>{
      if(url.pathname===testDetail) return catalogueJson(item);
      if(url.pathname===sections) return catalogueJson(cataloguePage([{...bankSectionSummary,id:secondBankSectionId,title:appended.title}]));
      if(url.pathname===`${sections}/${secondBankSectionId}/placement`) {
        item={...item,sections:[...item.sections,appended]};
        return catalogueJson({...bankSectionDto,id:secondBankSectionId,title:appended.title,practiceTestId:bankTestId});
      }
      if(url.pathname===`${testDetail}/section-order`&&init.method==='PUT') {
        item={...item,sections:[{...appended,sectionOrder:1},{...item.sections[0],sectionOrder:2}]};
        return catalogueJson(item);
      }
      throw new Error('Unexpected endpoint');
    });
    await start(`${route}?test=${bankTestId}`);
    fireEvent.click(await screen.findByRole('button',{name:'Attach section'}));
    const dialog=await screen.findByRole('dialog');
    const select=await within(dialog).findByText('Second passage');
    expect(select).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText('Standalone section'),{target:{value:secondBankSectionId}});
    fireEvent.click(within(dialog).getByRole('button',{name:'Attach section'}));
    expect(await screen.findByText('Part 2 · Second passage')).toBeVisible();
    fireEvent.click(screen.getByRole('button',{name:'Move Second passage up'}));
    await confirm();
    expect(await screen.findByText('Part 1 · Second passage')).toBeVisible();
    expect(body(`${sections}/${secondBankSectionId}/placement`,'PUT')).toEqual([{practiceTestId:bankTestId}]);
    expect(body(`${testDetail}/section-order`,'PUT')).toEqual([{sectionIds:[secondBankSectionId,bankSectionId]}]);
    expect(calls(testDetail)).toHaveLength(3);
  });

  it('loads the active part in the test editor and saves its context without leaving the test',async()=>{
    const otherPath=`${sections}/${secondBankSectionId}`;
    const second={id:secondBankSectionId,title:'Second passage',status:'DRAFT',sectionOrder:2,units:1};
    let part={...bankSectionDto,id:second.id,title:second.title,contentText:'Second part content'};
    backend((url,init)=>{
      if(url.pathname===testDetail) return catalogueJson({...bankTestDto,sections:[...bankTestDto.sections,second]});
      if(url.pathname===sectionDetail) return catalogueJson(bankSectionDto);
      if(url.pathname===otherPath){
        if(init.method==='PATCH') part={...part,contentText:'Updated part content'};
        return catalogueJson(part);
      }
      throw new Error('Unexpected endpoint');
    });
    await start(`${route}?test=${bankTestId}`);
    expect(await screen.findByDisplayValue(bankSectionDto.contentText)).toBeVisible();
    expect(screen.getByRole('heading',{name:'Question builder'})).toBeVisible();
    expect(screen.getByLabelText('Source')).toBeDisabled();
    const tabs=screen.getByRole('navigation',{name:'Test parts'});
    fireEvent.click(within(tabs).getByRole('button',{name:/Part 2/}));
    expect(await screen.findByDisplayValue('Second part content')).toBeVisible();
    fireEvent.click(screen.getByRole('button',{name:'Edit part content'}));
    const editor=await screen.findByRole('region',{name:'Edit section'});
    expect(editor.closest('.qb-context')).toBeInTheDocument();
    expect(within(tabs).getByRole('button',{name:/Part 1/})).toBeDisabled();
    fireEvent.change(within(editor).getByLabelText('Passage or context'),{target:{value:'Updated part content'}});
    fireEvent.click(within(editor).getByRole('button',{name:'Save changes'}));
    await waitFor(()=>expect(screen.getByLabelText('Context content')).toHaveValue('Updated part content'));
    expect(within(screen.getByRole('navigation',{name:'Test parts'})).getByRole('button',{name:/Part 2/})).toHaveAttribute('aria-pressed','true');
    expect(router.state.location.search).toBe(`?test=${bankTestId}`);
    expect(body(otherPath,'PATCH')).toEqual([{contentText:'Updated part content'}]);
  });

  it('edits a question with its Backend format and refreshes the section from the server',async()=>{
    let item=bankSectionDto;
    backend((url,init)=>{
      if(url.pathname===sectionDetail) return catalogueJson(item);
      if(url.pathname===`/api/v1/admin/questions/${bankQuestionId}`&&init.method==='PATCH'){
        item={...item,groups:[{...bankGroupDto,questions:[{...bankQuestionDto,content:'Revised prompt',answerData:{accepted:['shore','coast']}}]}]};
        return catalogueJson(item);
      }
      throw new Error('Unexpected endpoint');
    });
    await start(`${route}?section=${bankSectionId}`);
    fireEvent.click(await screen.findByRole('button',{name:'Edit question'}));
    const dialog=await screen.findByRole('region',{name:'Edit question'});
    expect(dialog.closest('.qb-question')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText('Question text'),{target:{value:'Revised prompt'}});
    fireEvent.change(within(dialog).getByLabelText(/Accepted answers/),{target:{value:'shore\ncoast'}});
    fireEvent.click(within(dialog).getByRole('button',{name:'Save question'}));
    expect(await screen.findByText('Revised prompt',{selector:'p'})).toBeVisible();
    expect(screen.getByText('Answer · shore, coast')).toBeVisible();
    expect(body(`/api/v1/admin/questions/${bankQuestionId}`,'PATCH')).toEqual([{
      content:'Revised prompt',questionData:{},answerData:{accepted:['shore','coast']},explanation:null,
    }]);
    expect(calls(sectionDetail)).toHaveLength(2);
  });

  it('lets Admin replace a removed correct choice in a multiple-answer question',async()=>{
    const options = ['A','B','C','D'].map(key=>({key,text:`Option ${key}`}));
    const group = {...bankGroupDto,questionType:'MULTIPLE_CHOICE_MULTIPLE'};
    let item = {...bankSectionDto,groups:[{...group,questions:[{
      ...bankQuestionDto,questionData:{options,selectCount:2},answerData:{keys:['A','B']},
    }]}]};
    const questionPath = `/api/v1/admin/questions/${bankQuestionId}`;
    backend((url,init)=>{
      if (url.pathname===sectionDetail) return catalogueJson(item);
      if (url.pathname===questionPath && init.method==='PATCH') {
        const input = JSON.parse(String(init.body));
        item={...item,groups:[{...group,questions:[{...bankQuestionDto,...input}]}]};
        return catalogueJson(item);
      }
      throw new Error('Unexpected endpoint');
    });
    await start(`${route}?section=${bankSectionId}`);
    fireEvent.click(await screen.findByRole('button',{name:'Edit question'}));
    const dialog = within(await screen.findByRole('region',{name:'Edit question'}));
    fireEvent.click(dialog.getByRole('button',{name:'Remove choice 1'}));
    fireEvent.click(dialog.getByRole('checkbox',{name:'C. Option C'}));
    fireEvent.click(dialog.getByRole('button',{name:'Save question'}));
    expect(await screen.findByText('Answer · B, C')).toBeVisible();
    expect(body(questionPath,'PATCH')).toEqual([{
      content:bankQuestionDto.content,questionData:{options:options.slice(1),selectCount:2},answerData:{keys:['B','C']},explanation:null,
    }]);
  });

  it('adds a group and reloads the section after an ambiguous write without resending it',async()=>{
    const groupPath = `${sectionDetail}/groups`;
    const existingGroupPath = `/api/v1/admin/question-groups/${bankGroupId}`;
    let item = bankSectionDto;
    backend((url,init)=>{
      if (url.pathname===sectionDetail) return catalogueJson(item);
      if (url.pathname===groupPath && init.method==='POST') {
        item={...item,groups:[...item.groups,{...bankGroupDto,id:secondBankGroupId,groupOrder:2,instruction:'Read the text',questions:[]}]};
        return catalogueJson(item,201);
      }
      if (url.pathname===existingGroupPath && init.method==='PATCH') {
        item={...item,groups:item.groups.map(group=>group.id===bankGroupId ? {...group,instruction:'Saved before disconnection'} : group)};
        throw new TypeError('Network connection lost');
      }
      throw new Error('Unexpected endpoint');
    });
    await start(`${route}?section=${bankSectionId}`);
    fireEvent.click(await screen.findByRole('button',{name:'Add group'}));
    const create = await screen.findByRole('region',{name:'Add question group'});
    fireEvent.change(within(create).getByLabelText('Instructions'),{target:{value:'Read the text'}});
    fireEvent.click(within(create).getByRole('button',{name:'Add group'}));
    expect(await screen.findByText('Read the text',{selector:'div.qb-rich-preview'})).toBeVisible();
    expect(body(groupPath,'POST')).toEqual([{
      questionType:'GAP_FILLING',instruction:'Read the text',content:null,imageUrl:null,sharedOptions:null,
    }]);
    fireEvent.click(screen.getAllByRole('button',{name:'Edit group'})[0]);
    const edit = await screen.findByRole('region',{name:'Edit question group'});
    fireEvent.change(within(edit).getByLabelText('Instructions'),{target:{value:'Saved before disconnection'}});
    fireEvent.click(within(edit).getByRole('button',{name:'Save group'}));
    expect(await within(edit).findByText(/previous change may have reached the server/)).toBeVisible();
    expect(within(edit).getByRole('button',{name:'Save group'})).toBeDisabled();
    fireEvent.click(within(edit).getByRole('button',{name:'Reload from Backend'}));
    expect(await screen.findByText('Saved before disconnection',{selector:'div.qb-rich-preview'})).toBeVisible();
    expect(calls(existingGroupPath,'PATCH')).toHaveLength(1);
    expect(calls(sectionDetail)).toHaveLength(3);
  });

  it('enforces publish checks, shows server validation and explains regrading before reactivation',async()=>{
    let item={...bankTestDto,status:'INACTIVE',editMode:'CONTENT_ONLY',publishCheck:{ready:true,issues:[]}};
    let reject = true;
    backend(url=>{
      if(url.pathname===testDetail) return catalogueJson(item);
      if(url.pathname===sectionDetail) return catalogueJson(bankSectionDto);
      if(url.pathname===`${testDetail}/status`) {
        if(reject) return catalogueJson({error:{code:'PUBLISH_REQUIREMENTS_NOT_MET',message:'Publication rejected',details:[{path:'sections',message:'Need 40 units'}]}},422);
        item={...item,status:'ACTIVE',editMode:'NONE'};
        return catalogueJson(item);
      }
      throw new Error('Unexpected endpoint');
    });
    await start(`${route}?test=${bankTestId}`);
    fireEvent.click(await screen.findByRole('button',{name:'Reactivate'}));
    expect(await screen.findByText(/Backend will regrade/i)).toBeVisible();
    await confirm();
    expect(await screen.findByRole('alert')).toHaveTextContent(/Publication rejected.*sections.*Need 40 units/);
    expect(screen.queryByText('Question Bank changes saved.')).toBeNull();
    reject = false;
    await confirm();
    expect(await screen.findByRole('button',{name:'Set inactive'})).toBeVisible();
    expect(screen.queryByRole('button',{name:'Edit details'})).toBeNull();
    expect(body(`${testDetail}/status`,'PUT')).toEqual([{status:'ACTIVE'},{status:'ACTIVE'}]);
    expect(calls(testDetail)).toHaveLength(2);
  });

  it('cancels a superseded list request and rejects late data after leaving Question Bank',async()=>{
    const late=deferred(), away=deferred();
    backend(url=>{
      if(url.pathname!==tests) throw new Error('Unexpected endpoint');
      const q=url.searchParams.get('q');
      if(!q) return late.promise;
      if(q==='leave') return away.promise;
      return catalogueJson(cataloguePage([{...bankTestSummary,title:'Latest filtered test'}]));
    });
    await start();
    const input=await screen.findByRole('searchbox');
    await waitFor(()=>expect(calls(tests)).toHaveLength(1));
    fireEvent.change(input,{target:{value:'latest'}});
    expect(await screen.findByRole('button',{name:'Open Latest filtered test'})).toBeVisible();
    expect(calls(tests)[0][1].signal?.aborted).toBe(true);
    fireEvent.change(input,{target:{value:'leave'}});
    await waitFor(()=>expect(calls(tests)).toHaveLength(3));
    await act(async()=>{await router.navigate('/workspace/admin/account');});
    expect(calls(tests)[2][1].signal?.aborted).toBe(true);
    await act(async()=>{late.resolve(catalogueJson(cataloguePage([bankTestSummary])));away.resolve(catalogueJson(cataloguePage([bankTestSummary])));});
    expect(screen.queryByText('Backend Reading test')).toBeNull();
  });
});
