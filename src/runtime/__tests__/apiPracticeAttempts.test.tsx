import { act, cleanup, configure, fireEvent, getConfig, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../App';
import { router } from '../../app/router';
import { catalogueError, catalogueJson, cataloguePage, catalogueSectionId, catalogueTestId, sectionDto, submittedAt, testDetailDto } from '../../test/practiceCatalogueFixtures';
import {
  activeAttemptDto, attemptSectionDto, groupDto, historyItemDto, practiceAttemptId, practiceQuestionId, questionDto, savedAnnotationDto, submittedAttemptDto,
} from '../../test/practiceAttemptFixtures';
import { readPracticeDraft } from '../../services/storage/practiceAttemptDraft';

const root = '/api/v1/practice/attempts', attemptPath = `${root}/${practiceAttemptId}`;
const reading = '/workspace/student/practice/reading';
const room = `${reading}?attempt=${practiceAttemptId}`;
const me = '/api/v1/users/me';
const refresh = '/api/v1/auth/refresh';
const studentId = '21a87c43-263f-4b56-aadd-455e1ff61818';
const student = { id: studentId, role:'STUDENT', status:'ACTIVE', email:'practice@example.test' };
const studentProfile = () => catalogueJson({ ...student, displayName:null, avatarUrl:null, createdAt:submittedAt, updatedAt:submittedAt });
const fetchApi = vi.fn<(url:string,init:RequestInit)=>Promise<Response>>();
const defaultTimeout = getConfig().asyncUtilTimeout;
const bodyOf = (path:string) => fetchApi.mock.calls.filter(([url, init])=>url===path&&init.body).map(([,init])=>JSON.parse(String(init.body)));

function backend(handler: (url:URL,init:RequestInit)=>Response|Promise<Response>) {
  fetchApi.mockImplementation(async (path, init) => {
    const url = new URL(path,'https://frontend.example.test');
    if (url.pathname===me) return studentProfile();
    return handler(url,init);
  });
}

async function start(path:string) {
  await router.navigate(path);
  return render(<App/>);
}
async function route(path:string) {
  await act(async()=>{ await router.navigate(path); });
}
async function send() {
  fireEvent.click(await screen.findByRole('button',{name:'Options'}));
  fireEvent.click(screen.getByRole('button',{name:/Go to submission page/i}));
  fireEvent.click(screen.getByRole('button',{name:'Submit practice'}));
  const confirm = screen.getByRole('button',{name:'Confirm submission'});
  fireEvent.click(confirm);
  fireEvent.click(confirm);
}

beforeEach(()=>{
  configure({ asyncUtilTimeout:5000 });
  fetchApi.mockReset();
  vi.stubEnv('MODE','api');
  vi.stubEnv('VITE_API_BASE_URL','/api/v1');
  vi.stubGlobal('Request',class extends Request {
    constructor(input:RequestInfo|URL,init?:RequestInit) { super(input,{ ...init, signal:undefined }); }
  });
  vi.stubGlobal('fetch',fetchApi);
});
afterEach(()=>{
  cleanup();
  configure({ asyncUtilTimeout:defaultTimeout });
  window.sessionStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('API practice attempts through the real router',()=>{
  it('starts a Section from the Catalogue once, restores the draft, then shows the Backend result',async()=>{
    backend((url,init)=>{
      if (url.pathname===`/api/v1/practice/sections/${catalogueSectionId}`) return catalogueJson(sectionDto);
      if (url.pathname===root&&init.method==='POST') return catalogueJson(activeAttemptDto,201);
      if (url.pathname===attemptPath) return catalogueJson(activeAttemptDto);
      if (url.pathname===`${attemptPath}/submit`) return catalogueJson(submittedAttemptDto);
      throw new Error('Unexpected request');
    });
    await start(`${reading}?section=${catalogueSectionId}`);
    const open = await screen.findByRole('button',{name:'Start section'});
    fireEvent.click(open);
    fireEvent.click(open);
    const answer = await screen.findByRole('textbox',{name:'Answer 1'});
    expect(bodyOf(root)).toEqual([{sectionId:catalogueSectionId}]);
    expect(router.state.location.search).toBe(`?attempt=${practiceAttemptId}`);
    expect(screen.getByText('Untimed practice',{exact:false})).toBeVisible();
    expect(screen.queryByText('The passage describes a river.')).toBeNull();
    fireEvent.change(answer,{target:{value:'river'}});
    await route(reading);
    await route(room);
    expect(await screen.findByRole('textbox',{name:'Answer 1'})).toHaveValue('river');
    await send();
    expect(await screen.findByRole('heading',{name:/Practice result/})).toBeVisible();
    expect(screen.getByText('1/1')).toBeVisible();
    expect(bodyOf(`${attemptPath}/submit`)).toEqual([{answers:[{questionId:practiceQuestionId,answer:{text:'river'}}],annotations:[]}]);
    expect(readPracticeDraft(studentId,practiceAttemptId).answers).toEqual([]);
    fireEvent.click(screen.getByRole('button',{name:'View detailed answers'}));
    fireEvent.click(screen.getByRole('button',{name:'Explanation'}));
    expect(await screen.findByText('The passage describes a river.')).toBeVisible();
    expect(screen.getByText('Score 1/1')).toBeVisible();
  });

  it('uses the chosen Full Test limit and submits only once at the Backend deadline',async()=>{
    const started = Date.now();
    const deadline = started+55*60*1000;
    const clock = vi.spyOn(Date,'now').mockReturnValue(started);
    const running = { ...activeAttemptDto, mode:'TEST', startedAt:new Date(started).toISOString(), timeLimitMinutes:55, deadlineAt:new Date(deadline).toISOString() };
    backend(url=>{
      if(url.pathname===`/api/v1/practice/tests/${catalogueTestId}`) return catalogueJson(testDetailDto);
      if(url.pathname===root) return catalogueJson(running,201);
      if(url.pathname===attemptPath) return catalogueJson(running);
      if(url.pathname===`${attemptPath}/submit`) return catalogueJson({ ...submittedAttemptDto, mode:'TEST',timeLimitMinutes:55,band:6.5 });
      throw new Error('Unexpected request');
    });
    await start(`${reading}?test=${catalogueTestId}`);
    fireEvent.change(await screen.findByLabelText('Time limit'),{target:{value:'55'}});
    fireEvent.click(screen.getByRole('button',{name:'Start full test'}));
    expect(await screen.findByLabelText('Time remaining')).toHaveTextContent('00:55:00');
    expect(bodyOf(root)).toEqual([{practiceTestId:catalogueTestId,timeLimitMinutes:55}]);
    clock.mockReturnValue(deadline+100);
    expect(await screen.findByRole('heading',{name:/Practice result/})).toBeVisible();
    expect(screen.getByText('6.5')).toBeVisible();
    expect(bodyOf(`${attemptPath}/submit`)).toEqual([{answers:[],annotations:[]}]);
  });

  it('uses Listening media, keyed choices and question navigation from the server', async()=>{
    const questionData = { selectCount:2, options:[{key:'A',text:'River'},{key:'B',text:'Forest'},{key:'C',text:'Coast'}] };
    const secondId = '02b59343-d1a5-4204-8e14-7a0a2bdfd1e1';
    const audioUrl = 'https://assets.example.test/part-2.mp3';
    const listening = {
      ...activeAttemptDto,
      content:{sections:[{...attemptSectionDto,skill:'LISTENING',audioUrl,contentText:'Listening section context',groups:[{
        ...groupDto,questionType:'MULTIPLE_CHOICE_MULTIPLE',questions:[
          {...questionDto, units:2, questionData},
          {...questionDto,id:secondId,number:3,units:2,questionData},
        ],
      }]}]},
    };
    backend(url=>{
      if (url.pathname===attemptPath) return catalogueJson(listening);
      if (url.pathname===`${attemptPath}/submit`) return catalogueError(400,'INVALID_ANSWERS');
      throw new Error('Unexpected request');
    });
    await start(`/workspace/student/practice/listening?attempt=${practiceAttemptId}`);
    expect(await screen.findByLabelText('Part audio')).toHaveAttribute('src',audioUrl);
    expect(screen.getByText('Listening section context',{selector:'span:not([hidden])'})).toBeVisible();
    const rivers = screen.getAllByRole('checkbox',{name:'A. River'});
    fireEvent.click(rivers[0]);
    fireEvent.click(screen.getAllByRole('checkbox',{name:'C. Coast'})[0]);
    expect(screen.getAllByRole('checkbox',{name:'B. Forest'})[0]).toBeDisabled();
    const nextQuestion = screen.getByRole('button',{name:/Go to question 3, Part 2/});
    fireEvent.click(nextQuestion);
    expect(nextQuestion).toHaveAttribute('aria-current','step');
    await send();
    expect(await screen.findByRole('alert')).toHaveTextContent('INVALID_ANSWERS');
    expect(bodyOf(`${attemptPath}/submit`)).toEqual([{answers:[{questionId:practiceQuestionId,answer:{keys:['A','C']}}],annotations:[]}]);
  });

  it('retains a lost start without trying another POST on navigation', async()=>{
    const detail = `${reading}?section=${catalogueSectionId}`;
    backend((url,init)=>{
      if (url.pathname===`/api/v1/practice/sections/${catalogueSectionId}`) return catalogueJson(sectionDto);
      if (url.pathname===root&&init.method==='POST') return Promise.reject(new TypeError('Connection dropped'));
      throw new Error('Unexpected request');
    });
    await start(detail);
    fireEvent.click(await screen.findByRole('button',{name:'Start section'}));
    expect(await screen.findByText(/previous start has no confirmed attempt ID/i)).toBeVisible();
    await route('/workspace/student/account');
    await route(detail);
    expect(await screen.findByText(/previous start has no confirmed attempt ID/i)).toBeVisible();
    expect(bodyOf(root)).toHaveLength(1);
    expect(screen.getByRole('button',{name:'Choose a new attempt'})).toBeEnabled();
  });

  it('checks the attempt after a lost submit response and shows the already saved result',async()=>{
    let submitted = false;
    backend(url=>{
      if (url.pathname===attemptPath) return catalogueJson(submitted?submittedAttemptDto:activeAttemptDto);
      if (url.pathname===`${attemptPath}/submit`) {
        submitted=true;
        return Promise.reject(new TypeError('Connection dropped'));
      }
      throw new Error('Unexpected request');
    });
    await start(room);
    await send();
    expect(await screen.findByRole('heading',{name:/Practice result/})).toBeVisible();
    expect(bodyOf(`${attemptPath}/submit`)).toHaveLength(1);
    expect(fetchApi.mock.calls.filter(([path])=>path===attemptPath)).toHaveLength(2);
  });

  it('checks status before an explicit retry when the lost submission is still in progress',async()=>{
    backend(url=>{
      if (url.pathname===attemptPath) return catalogueJson(activeAttemptDto);
      if (url.pathname===`${attemptPath}/submit`) {
        return bodyOf(`${attemptPath}/submit`).length===1 ? Promise.reject(new TypeError('Connection dropped')) : catalogueJson(submittedAttemptDto);
      }
      throw new Error('Unexpected request');
    });
    await start(room);
    await send();
    expect(await screen.findByRole('alert')).toHaveTextContent(/server reports this attempt is still in progress/i);
    expect(bodyOf(`${attemptPath}/submit`)).toHaveLength(1);
    await send();
    expect(await screen.findByRole('heading',{name:/Practice result/})).toBeVisible();
    expect(bodyOf(`${attemptPath}/submit`)).toHaveLength(2);
  });

  it('loads paginated history and saves a changed note with the replacement contract',async()=>{
    backend(url=>{
      if (url.pathname===root) return catalogueJson(cataloguePage([historyItemDto],Number(url.searchParams.get('page')),21));
      if (url.pathname===attemptPath) return catalogueJson(submittedAttemptDto);
      if (url.pathname===`${attemptPath}/annotations`) return catalogueJson({ annotations:[{ ...savedAnnotationDto, content:'Updated note' }] });
      throw new Error('Unexpected request');
    });
    await start('/workspace/student/history');
    expect(await screen.findByRole('table',{name:`Attempts for ${historyItemDto.target.title}`})).toBeVisible();
    fireEvent.click(screen.getByRole('button',{name:'Next page'}));
    expect(await screen.findByText('Page 2 of 2')).toBeVisible();
    fireEvent.click(screen.getByRole('link',{name:'View result'}));
    fireEvent.click(await screen.findByRole('button',{name:'View detailed answers'}));
    fireEvent.click(screen.getByRole('button',{name:'Notes'}));
    fireEvent.change(screen.getByRole('textbox',{name:'Note 1'}),{target:{value:'Updated note'}});
    fireEvent.click(screen.getByRole('button',{name:'Save annotations'}));
    expect(await screen.findByText('Annotations saved.')).toBeVisible();
    expect(bodyOf(`${attemptPath}/annotations`)).toEqual([{ annotations:[{
      sectionId:catalogueSectionId,type:'NOTE',selectedText:'Synthetic',anchor:savedAnnotationDto.anchor,content:'Updated note',
    }]}]);
  });

  it('prevents submission after session expiry and keeps the prior draft out of a different account',async()=>{
    const other = { ...student,id:'31a87c43-263f-4b56-aadd-455e1ff61818', email:'other@example.test' };
    let expired = false, switched = false;
    fetchApi.mockImplementation(async path=>{
      if (path===me) return switched ? catalogueJson({ ...other,displayName:null,avatarUrl:null,createdAt:submittedAt,updatedAt:submittedAt })
        : expired ? catalogueError(401,'UNAUTHENTICATED') : studentProfile();
      if (path===refresh) return catalogueError(401,'UNAUTHENTICATED');
      if (path==='/api/v1/auth/login') { switched=true; return catalogueJson(other); }
      if (path===attemptPath) return catalogueJson(activeAttemptDto);
      throw new Error('Unexpected request');
    });
    await start(room);
    fireEvent.change(await screen.findByRole('textbox',{name:'Answer 1'}),{target:{value:'First student draft'}});
    expired=true;
    await send();
    const email=await screen.findByLabelText('Email address');
    expect(bodyOf(`${attemptPath}/submit`)).toHaveLength(0);
    fireEvent.change(email,{target:{value:other.email}});
    fireEvent.change(screen.getByLabelText('Password',{exact:true}),{target:{value:'synthetic-password'}});
    fireEvent.click(screen.getByRole('button',{name:'Log in'}));
    expect(await screen.findByRole('textbox',{name:'Answer 1'})).toHaveValue('');
    expect(readPracticeDraft(studentId,practiceAttemptId).answers).toEqual([[practiceQuestionId,'First student draft']]);
  });

  it('distinguishes history loading and error from an empty successful page',async()=>{
    let empty=false;
    backend(async()=>{
      if (!empty) throw new TypeError('Offline');
      return catalogueJson(cataloguePage([]));
    });
    await start('/workspace/student/history');
    expect(await screen.findByRole('alert')).toHaveTextContent(/service could not be reached/i);
    empty=true;
    fireEvent.click(screen.getByRole('button',{name:'Try again'}));
    expect(await screen.findByText('No submitted attempts on this page.')).toBeVisible();
    await waitFor(()=>expect(fetchApi.mock.calls.filter(([path])=>path.startsWith(root))).toHaveLength(2));
  });
});
