import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../App';
import { router } from '../../app/router';
import { catalogueError, catalogueJson, cataloguePage, catalogueSectionId, sectionDto, submittedAt } from '../../test/practiceCatalogueFixtures';
import { activeAttemptDto, historyItemDto, practiceAttemptId } from '../../test/practiceAttemptFixtures';
import { bankSectionDto, bankSectionId, bankTestDto, bankTestId, bankTestSummary } from '../../test/adminQuestionBankFixtures';
import { applicationDraftStore } from '../../services/auth/applicationDraft';
import { forumBankSection, forumComment, forumPost, forumPostDetail, forumPostId, forumSectionId, publicForumSection } from '../../test/forumFixtures';

const me = '/api/v1/users/me';
const fetchApi = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const studentId = '7baf9e8a-8e32-48b7-8599-fdf99a3cee88';
const adminTests = '/api/v1/admin/practice-tests';
const attempts = '/api/v1/practice/attempts';

function respondAs(role: 'guest' | 'STUDENT' | 'TEACHER' | 'ADMIN', forumData = false) {
  let displayName='Audit fixture';
  fetchApi.mockImplementation(async (input, init) => {
    const url = new URL(input,'https://frontend.example.test');
    if (url.pathname === '/api/v1/auth/refresh' || (url.pathname===me&&role==='guest')) return catalogueError(401,'UNAUTHENTICATED');
    if (url.pathname===me) {
      if (init.method==='PATCH') displayName=JSON.parse(String(init.body)).displayName;
      return catalogueJson({ id:studentId,role,status:'ACTIVE',email:'fixture@example.test',
        displayName,avatarUrl:null,createdAt:submittedAt,updatedAt:submittedAt });
    }
    if (url.pathname === '/api/v1/practice/sections') return catalogueJson(cataloguePage([{
      ...sectionDto, skill:url.searchParams.get('skill') ?? sectionDto.skill,
    }]));
    if (url.pathname==='/api/v1/forum/sections') return catalogueJson(cataloguePage(forumData?[publicForumSection]:[]));
    if (url.pathname===`/api/v1/forum/sections/${forumSectionId}`) return catalogueJson(publicForumSection);
    if (url.pathname==='/api/v1/forum/submissions') return catalogueJson(cataloguePage(forumData?[forumPost]:[]));
    if (url.pathname===`/api/v1/forum/submissions/${forumPostId}`) return catalogueJson(forumPostDetail);
    if (url.pathname===`/api/v1/forum/submissions/${forumPostId}/comments`) {
      return init.method==='POST'?catalogueJson({...forumComment,content:JSON.parse(String(init.body)).content},201):catalogueJson({items:[forumComment]});
    }
    if (url.pathname==='/api/v1/admin/forum-sections' && role==='ADMIN') return catalogueJson(cataloguePage([forumBankSection]));
    if (url.pathname===`/api/v1/admin/forum-sections/${forumSectionId}` && role==='ADMIN') return catalogueJson(forumBankSection);
    if (url.pathname===`/api/v1/admin/forum-sections/${forumSectionId}/status` && role==='ADMIN') return catalogueJson({...forumBankSection,status:'ACTIVE'});
    if (url.pathname===attempts) return init.method==='POST' ? catalogueJson(activeAttemptDto,201) : catalogueJson(cataloguePage([historyItemDto]));
    if (url.pathname===`${attempts}/${practiceAttemptId}`) return catalogueJson(activeAttemptDto);
    if (url.pathname===adminTests && role==='ADMIN') return catalogueJson(cataloguePage([bankTestSummary]));
    if (url.pathname===`${adminTests}/${bankTestId}` && role==='ADMIN') return catalogueJson(bankTestDto);
    if (url.pathname===`/api/v1/admin/practice-sections/${bankSectionId}` && role==='ADMIN') return catalogueJson(bankSectionDto);
    throw new Error(`Unexpected request ${init.method} ${url.pathname}`);
  });
}
async function start(path:string) {
  await router.navigate(path);
  render(<App/>);
}
async function open(path:string) {
  await act(async()=>{await router.navigate(path);});
}
function writes() {
  return fetchApi.mock.calls.filter(([path,init])=>!(init.method==='GET'||path==='/api/v1/auth/refresh'));
}

beforeEach(()=>{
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
  sessionStorage.clear();
  localStorage.clear();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Functional availability through the API runtime',()=>{
  it.each([
    ['/mocks','Mock Tests','Start test'],
    ['/sample/reading/missing','Sample preview','Start exercise'],
    ['/verify','Verify your email','Activate account'],
    ['/forgot-password','Forgot your password?','Continue'],
  ])('keeps %s and its unavailable action visible',async(route,title,action)=>{
    respondAs('guest');
    await start(route);
    expect(await screen.findByRole('heading',{name:title})).toBeVisible();
    expect(screen.getByRole('button',{name:action})).toBeDisabled();
    if (title==='Mock Tests') {
      const card=screen.getByRole('heading',{name:'Full IELTS Mock Test'}).closest('article')!;
      expect(card).toHaveClass('reading-library-card');
      expect(within(card).getByText('120 minutes')).toBeVisible();
      expect(within(card).getByText('80 questions')).toBeVisible();
      expect(within(card).getByText(/Combined timed mock tests are unavailable/)).toBeVisible();
      expect(card.querySelector('.reading-library-actions')?.firstElementChild).toBe(screen.getByRole('button',{name:action}));
    }
    if (title==='Sample preview') {
      expect(screen.getByRole('heading',{name:'Reading passage'})).toBeVisible();
      expect(screen.getByRole('heading',{name:'Sample questions'})).toBeVisible();
      expect(screen.getByRole('link',{name:'Back to Reading practice'})).toHaveAttribute('href','/practice/reading');
    }
    expect(screen.queryByText('Hotel Booking')).not.toBeInTheDocument();
    expect(writes()).toHaveLength(0);
  });

  it.each(['writing','speaking'])('keeps filters and displays a real empty %s catalogue',async skill=>{
    respondAs('guest');
    await start(`/practice/${skill}`);
    expect(await screen.findByText('No exercises match these filters.')).toBeVisible();
    expect(screen.getByRole('searchbox')).toBeVisible();
    const request=fetchApi.mock.calls.find(([path])=>path.startsWith('/api/v1/forum/sections'));
    expect(request?.[0]).toContain(`skill=${skill.toUpperCase()}`);
    expect(request?.[1].credentials).toBe('omit');
    expect(writes()).toHaveLength(0);
  });

  it('opens the volunteer application form without loading an earlier browser draft or submitting evidence', async()=>{
    respondAs('guest');
    const loadDraft = vi.spyOn(applicationDraftStore,'load');
    const saveDraft = vi.spyOn(applicationDraftStore,'save');
    await start('/apply');
    expect(await screen.findByRole('heading',{name:'Volunteer as a teacher'})).toBeVisible();
    const form = screen.getByRole('button',{name:'Submit application'}).closest('form')!;
    expect(within(form).getByLabelText('Qualifications')).toBeVisible();
    expect(within(form).getByRole('button',{name:'Save application draft'})).toBeDisabled();
    expect(within(form).getByRole('button',{name:'Submit application'})).toBeDisabled();
    fireEvent.submit(form);
    fireEvent.click(screen.getByRole('link',{name:'Check application status'}));
    expect(await screen.findByRole('heading',{name:'Welcome back'})).toBeVisible();
    expect(screen.getByText('Application status is unavailable in API mode.')).toBeVisible();
    expect(loadDraft).not.toHaveBeenCalled();
    expect(saveDraft).not.toHaveBeenCalled();
    expect(writes()).toHaveLength(0);
  });

  it('keeps the Forum feed, filters, direct discussion and authorized composer without posting',async()=>{
    respondAs('STUDENT');
    await start('/workspace/student/forum');
    expect(await screen.findByRole('searchbox',{name:'Search discussions'})).toBeVisible();
    expect(screen.getByRole('combobox',{name:'Visibility filter'})).toBeVisible();
    fireEvent.click(screen.getByRole('button',{name:'+ New post'}));
    const composer = await screen.findByRole('dialog',{name:'Create a discussion'});
    fireEvent.change(within(composer).getByLabelText(/Title/),{target:{value:'Audit draft'}});
    expect(within(composer).getByRole('button',{name:'Publish post'})).toBeDisabled();
    expect(within(composer).getByLabelText(/Visibility/)).toBeVisible();
    fireEvent.click(within(composer).getByRole('button',{name:'Cancel'}));
    await open('/forum/post/example');
    expect(await screen.findByText('Discussion unavailable.')).toBeVisible();
    expect(writes()).toHaveLength(0);
  });

  it('opens a Backend exercise from a public Writing card without submitting',async()=>{
    respondAs('guest',true);
    await start('/practice/writing');
    const heading=await screen.findByRole('heading',{name:publicForumSection.title});
    const card=heading.closest('article')!;
    expect(card).toHaveClass('reading-library-card');
    expect(card.querySelector('.reading-library-actions')?.firstElementChild).toBe(within(card).getByRole('button',{name:'Start'}));
    fireEvent.click(within(card).getByRole('link',{name:'View exercise'}));
    expect(await screen.findByText('Discuss transport choices.')).toBeVisible();
    expect(screen.getByRole('button',{name:'Start exercise'})).toBeDisabled();
    expect(writes()).toHaveLength(0);
  });

  it('opens an actual discussion and uses the original reply control',async()=>{
    respondAs('TEACHER',true);
    await start(`/forum/post/${forumPostId}`);
    const dialog=await screen.findByRole('dialog');
    expect(await within(dialog).findByText('Fixture response')).toBeVisible();
    expect(within(dialog).getByRole('button',{name:'Share'})).toBeVisible();
    expect(within(dialog).queryByRole('button',{name:'Share (0)'})).not.toBeInTheDocument();
    expect(await within(dialog).findByText('Fixture feedback')).toBeVisible();
    fireEvent.click(within(dialog).getByRole('button',{name:'Reply'}));
    fireEvent.change(within(dialog).getByRole('textbox',{name:'Your reply'}),{target:{value:'  Fixture reply  '}});
    fireEvent.click(within(dialog).getByRole('button',{name:'Post reply'}));
    await waitFor(()=>expect(within(dialog).getByRole('textbox',{name:'Your reply'})).toHaveValue(''));
    expect(writes()).toEqual([[`/api/v1/forum/submissions/${forumPostId}/comments`,
      expect.objectContaining({method:'POST',body:JSON.stringify({content:'Fixture reply',parentId:forumComment.id})})]]);
  });

  it('saves the display name from the original account form and preserves the photo control',async()=>{
    respondAs('STUDENT');
    await start('/workspace/student/account');
    const field=await screen.findByLabelText('Display name');
    fireEvent.change(field,{target:{value:'  Updated fixture  '}});
    fireEvent.click(screen.getByRole('button',{name:'Save changes'}));
    expect(await screen.findByText('Profile saved.')).toBeVisible();
    expect(field).toHaveValue('Updated fixture');
    expect(screen.getByRole('button',{name:'Choose photo'})).toBeDisabled();
    expect(writes()).toEqual([[me,expect.objectContaining({method:'PATCH',body:JSON.stringify({displayName:'Updated fixture'})})]]);
  });

  it('publishes an authorized standalone Writing section after explicit confirmation',async()=>{
    respondAs('ADMIN');
    const confirm=vi.spyOn(window,'confirm').mockReturnValue(true);
    await start('/workspace/admin/question-bank');
    fireEvent.click(await screen.findByRole('button',{name:'Writing and Speaking sections'}));
    fireEvent.click(await screen.findByRole('button',{name:`Open ${forumBankSection.title}`}));
    fireEvent.click(await screen.findByRole('button',{name:'Publish'}));
    expect(await screen.findByRole('button',{name:'Archive'})).toBeVisible();
    expect(confirm).toHaveBeenCalledOnce();
    expect(writes()).toEqual([[`/api/v1/admin/forum-sections/${forumSectionId}/status`,
      expect.objectContaining({method:'PUT',body:JSON.stringify({status:'ACTIVE'})})]]);
  });

  it('shows actual Listening cards on the home page and restores guest sign-in entry',async()=>{
    respondAs('guest');
    await start('/');
    const heading = await screen.findByRole('heading',{name:sectionDto.title});
    const article = heading.closest('article')!;
    expect(within(article).getByRole('link',{name:'View details'})).toHaveAttribute('href',`/practice/listening?section=${catalogueSectionId}`);
    fireEvent.click(within(article).getByRole('button',{name:'Start'}));
    expect(await screen.findByRole('dialog')).toBeVisible();
    expect(screen.queryByText('Hotel Booking')).not.toBeInTheDocument();
    expect(writes()).toHaveLength(0);
  });

  it('starts a Student section from its card and opens the actual Backend attempt',async()=>{
    respondAs('STUDENT');
    await start('/workspace/student/practice/reading');
    const card = (await screen.findByRole('heading',{name:sectionDto.title})).closest('article')!;
    fireEvent.click(within(card).getByRole('button',{name:'Start'}));
    await waitFor(()=>expect(router.state.location.search).toBe(`?attempt=${practiceAttemptId}`));
    expect(await screen.findByRole('textbox',{name:'Answer 1'})).toBeVisible();
    expect(writes()).toEqual([[attempts,expect.objectContaining({method:'POST',body:JSON.stringify({sectionId:catalogueSectionId})})]]);
  });

  it('restores teacher contribution, grading and the account password form while forbidding Admin management',async()=>{
    respondAs('TEACHER');
    await start('/workspace/teacher');
    expect(await screen.findByRole('heading',{name:'Contribution activity'})).toBeVisible();
    expect(screen.getByRole('heading',{name:'Submission queue'})).toBeVisible();
    fireEvent.click(screen.getByRole('link',{name:'View history'}));
    expect(await screen.findByText('Grading history is unavailable in API mode.')).toBeVisible();
    await open('/workspace/teacher/account');
    fireEvent.click(await screen.findByRole('button',{name:'Change password'}));
    expect(screen.getByLabelText('Current password')).toBeDisabled();
    expect(screen.getByRole('button',{name:'Update password'})).toBeDisabled();
    await open('/workspace/admin/users');
    await waitFor(()=>expect(router.state.location.pathname).toBe('/workspace/teacher'));
    expect(fetchApi.mock.calls.some(([path])=>path.startsWith('/api/v1/admin/'))).toBe(false);
    expect(writes()).toHaveLength(0);
  });

  it('restores admin dashboard links, account filters, applications and report status',async()=>{
    respondAs('ADMIN');
    await start('/workspace/admin');
    expect(await screen.findByRole('heading',{name:'Assessment overview'})).toBeVisible();
    fireEvent.click(screen.getByRole('link',{name:/Manage users/}));
    expect(await screen.findByRole('searchbox',{name:'Search accounts'})).toBeVisible();
    await open('/workspace/admin/applications');
    expect(await screen.findByRole('searchbox',{name:'Search pending applications'})).toBeVisible();
    await open('/workspace/admin/moderation');
    expect(await screen.findByRole('heading',{name:'Community reports'})).toBeVisible();
    expect(screen.getByRole('combobox',{name:'Status'})).toBeVisible();
    expect(writes()).toHaveLength(0);
  });

  it('opens the composite draft and the Excel and preview dialogs without a mock write or answer exposure',async()=>{
    respondAs('ADMIN');
    await start('/workspace/admin/question-bank');
    fireEvent.click(await screen.findByRole('button',{name:'+ Create mock test'}));
    expect(screen.getByRole('heading',{name:'Create mock test'})).toBeVisible();
    expect(screen.getByRole('button',{name:'Save mock draft'})).toBeDisabled();
    fireEvent.click(screen.getByRole('button',{name:/Question Bank/}));
    fireEvent.click(await screen.findByRole('button',{name:`Open ${bankTestDto.title}`}));
    fireEvent.click(await screen.findByRole('button',{name:'Import Excel'}));
    const excel = await screen.findByRole('dialog',{name:'Review Excel import'});
    expect(within(excel).getByRole('button',{name:'Import into editor'})).toBeDisabled();
    const {Workbook}=await import('exceljs');
    const workbook=new Workbook();
    const sheet=workbook.addWorksheet('Questions');
    sheet.addRow(['Part','Group_Instruction','Question_Type','Question_Number','Question_Text','Correct_Answers']);
    sheet.addRow([1,'Choose the answer','TRUE_FALSE_NG',1,'Transport is available.','Invalid']);
    const bytes=new Uint8Array(await workbook.xlsx.writeBuffer()).slice().buffer;
    const file=new File([bytes],'exercise.xlsx');
    Object.defineProperty(file,'arrayBuffer',{value:async()=>bytes});
    fireEvent.change(within(excel).getByLabelText('Choose Excel workbook'),{target:{files:[file]}});
    const cell=await within(excel).findByLabelText('Row 1 Correct_Answers');
    expect(cell).toHaveAttribute('aria-invalid','true');
    fireEvent.change(cell,{target:{value:'True'}});
    expect(cell).toHaveAttribute('aria-invalid','false');
    expect(within(excel).getByRole('button',{name:'Import into editor'})).toBeDisabled();
    fireEvent.click(within(excel).getByRole('button',{name:'Cancel'}));
    fireEvent.click(screen.getByRole('button',{name:'Preview'}));
    const preview = await screen.findByRole('dialog',{name:'Test preview'});
    expect(await within(preview).findByText(bankSectionDto.contentText)).toBeVisible();
    expect(within(preview).queryByText('shore')).not.toBeInTheDocument();
    expect(writes()).toHaveLength(0);
  });
});
