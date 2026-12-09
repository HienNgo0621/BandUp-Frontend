import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../../contexts/AuthContext';
import { RepositoryIntegrationProvider } from '../../contexts/RepositoryIntegrationContext';
import { createMockRepositoryAccess, type RepositoryAccessFactory } from '../../services/repositories/revisionAccess';
import { createDevelopmentFixture } from '../../runtime/developmentData';
import { repositoryHarness } from '../../test/repositoryHarness';
import { RepositoryReadingLibrary } from '../RepositoryReadingLibrary';
import { RepositoryPracticePage } from '../RepositoryPracticePage';
import { matchesReading } from '../../components/public/ReadingLibraryLayout';
import { readingFilterMetadata, readingSections } from '../../services/repositories/practiceSession';
import type { ReactNode } from 'react';
import type { User } from '../../types/user';
function LocationProbe(){const location=useLocation();return <output data-testid="location-probe">{JSON.stringify({pathname:location.pathname,state:location.state})}</output>;}
function fixture(){
 const s=createDevelopmentFixture();const original=s.questionBank[0];
 s.questionBank.push({...original,id:'draft-reading',title:'Confidential draft',status:'Draft'}, {...original,id:'incomplete-reading',title:'Incomplete material',sections:undefined});
 return s;
}
function setup(){const h=repositoryHarness(fixture());const createAccess:RepositoryAccessFactory=resolvePrincipal=>({...createMockRepositoryAccess({storage:h.storage,resolvePrincipal,enableAttemptWorkflows:true}),runtimeEnabled:true});
 const open=(user:User|null,path:string,children:ReactNode)=>render(<AuthContext.Provider value={{user,role:user?.role??'guest',isAuthenticated:!!user,login:async()=>({ok:false,reason:'unavailable'}),logout:vi.fn()}}><RepositoryIntegrationProvider createAccess={createAccess}><MemoryRouter initialEntries={[path]}>{children}</MemoryRouter></RepositoryIntegrationProvider></AuthContext.Provider>);
 return {...h,open,createAccess};}
describe('shared published Reading catalogue',()=>{
 it('shows only eligible published content to guests, never answer keys, and preserves the selected ID',async()=>{const h=setup();const v=h.open(null,'/practice/reading',<><RepositoryReadingLibrary/><LocationProbe/></>);try{
 const title=h.fixture.questionBank[0].title;expect(await screen.findByRole('heading',{name:title})).toBeInTheDocument();expect(screen.queryByText('Confidential draft')).not.toBeInTheDocument();expect(screen.queryByText('Incomplete material')).not.toBeInTheDocument();
 expect(screen.queryByText('You are browsing as a guest.')).not.toBeInTheDocument();
 fireEvent.click(screen.getByRole('button',{name:'Start'}));expect(screen.getByRole('dialog',{name:'Log in to start?'})).toBeInTheDocument();expect(screen.queryByText('Continue as guest')).not.toBeInTheDocument();expect(h.persisted().attempts).toEqual([]);
 fireEvent.click(screen.getByRole('button',{name:'Cancel'}));expect(screen.queryByRole('dialog')).not.toBeInTheDocument();expect(screen.getByTestId('location-probe')).toHaveTextContent('/practice/reading');
 const result=await h.createAccess(()=>null).repositories.content.published();expect(JSON.stringify(result)).not.toMatch(/answerKey|acceptedAnswers|explanation/);expect(h.persisted().attempts).toEqual([]);
 fireEvent.change(screen.getByLabelText('Find a reading activity'),{target:{value:'zz-no-match'}});expect(screen.getByText('No matching reading activities.')).toBeInTheDocument();expect(screen.queryByRole('button',{name:'Clear search'})).not.toBeInTheDocument();fireEvent.change(screen.getByLabelText('Find a reading activity'),{target:{value:''}});expect(screen.getByRole('heading',{name:title})).toBeInTheDocument();
 fireEvent.click(screen.getByRole('button',{name:'Collapse filters'}));expect(screen.getByRole('button',{name:'Expand filters'})).toHaveAttribute('aria-expanded','false');fireEvent.click(screen.getByRole('button',{name:'Expand filters'}));
 fireEvent.click(screen.getByRole('button',{name:'Start'}));fireEvent.click(screen.getByRole('link',{name:'Log in'}));expect(screen.getByTestId('location-probe')).toHaveTextContent('/login');expect(screen.getByTestId('location-probe')).toHaveTextContent(`?set=${encodeURIComponent(h.fixture.questionBank[0].id)}`);expect(h.persisted().attempts).toEqual([]);
 }finally{v.unmount();h.storage.dispose();}});
 it('starts exactly the selected set only after the student clicks',async()=>{const h=setup();const selected=h.fixture.questionBank[0];const v=h.open(h.fixture.users[0],`/workspace/student/practice/reading?set=${encodeURIComponent(selected.id)}`,<RepositoryPracticePage/>);try{
 expect(await screen.findByRole('heading',{name:selected.title})).toBeInTheDocument();expect(h.persisted().attempts).toEqual([]);fireEvent.click(screen.getByRole('button',{name:'Start'}));await waitFor(()=>expect(h.persisted().attempts).toHaveLength(1));expect(h.persisted().attempts[0].questionSetId).toBe(selected.id);
 }finally{v.unmount();h.storage.dispose();}});
 it('does not substitute an unknown set or start automatically',async()=>{const h=setup();const v=h.open(h.fixture.users[0],'/workspace/student/practice/reading?set=unknown',<RepositoryPracticePage/>);try{expect(await screen.findByText('This reading activity is unavailable. Select Show all activities.')).toBeInTheDocument();expect(screen.queryByRole('button',{name:'Start'})).not.toBeInTheDocument();expect(h.persisted().attempts).toEqual([]);fireEvent.click(screen.getByRole('button',{name:'Show all activities'}));expect(await screen.findByRole('heading',{name:h.fixture.questionBank[0].title})).toBeInTheDocument();}finally{v.unmount();h.storage.dispose();}});
});

describe('Reading library filters and owner-specific labels',()=>{
 it('filters real question types and preserves search when filters reset',async()=>{const h=setup();const v=h.open(null,'/practice/reading',<RepositoryReadingLibrary/>);try{
  const title=h.fixture.questionBank[0].title;await screen.findByRole('heading',{name:title});
  expect(screen.getByRole('checkbox',{name:'Short Answer'})).toBeInTheDocument();
  expect(screen.getByRole('checkbox',{name:'True / False / Not Given'})).toBeInTheDocument();
  expect(screen.getByRole('checkbox',{name:'BandUp practice material'})).toBeInTheDocument();
  fireEvent.click(screen.getByRole('checkbox',{name:'Short Answer'}));
  expect(screen.getByRole('heading',{name:title})).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Find a reading activity'),{target:{value:'nothing-matches'}});
  expect(screen.queryByRole('heading',{name:title})).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Reset filters'}));
  expect(screen.getByLabelText('Find a reading activity')).toHaveValue('nothing-matches');
  expect(screen.getByText('No matching reading activities.')).toBeInTheDocument();
  expect(screen.queryByRole('button',{name:'Clear search'})).not.toBeInTheDocument();
 }finally{v.unmount();h.storage.dispose();}});
 it('shows Continue only for the owner of an unfinished attempt',async()=>{const h=setup();const owner=h.fixture.users[0];const other=h.fixture.users[1];const set=h.fixture.questionBank[0];
 const r=await h.createAccess(()=>({userId:owner.id,role:'student'})).repositories.attempts.start(set.id,{expectedRevision:0,operationId:'library-owner-attempt'});expect(r.ok).toBe(true);
 const a=h.open(owner,'/practice/reading',<RepositoryReadingLibrary/>);try{expect(await screen.findByRole('button',{name:'Continue'})).toBeInTheDocument();expect(screen.queryByRole('heading',{name:'Your attempts'})).not.toBeInTheDocument();expect(h.persisted().attempts).toHaveLength(1);}finally{a.unmount();}
 const b=h.open(other,'/practice/reading',<RepositoryReadingLibrary/>);try{expect(await screen.findByRole('button',{name:'Start'})).toBeInTheDocument();expect(screen.queryByRole('button',{name:'Continue'})).not.toBeInTheDocument();expect(h.persisted().attempts).toHaveLength(1);}finally{b.unmount();h.storage.dispose();}
 });
});

describe('Reading catalog metadata and continue interaction',()=>{
 it('uses only explicitly labeled passages and validated question group types',()=>{
  const set=fixture().questionBank[0];const sections=readingSections(set);expect(sections.ok).toBe(true);if(!sections.ok)throw new Error('Invalid fixture');
  const actual=readingFilterMetadata(sections.value);expect(actual).toMatchObject({passages:[],questionCount:3});expect(actual.questionTypes).toEqual(['Short Answer','True / False / Not Given']);
  const explicit=readingFilterMetadata(sections.value.map(section=>({...section,title:'Passage 2: A garden'})));expect(explicit.passages).toEqual(['Passage 2']);
  const item={id:set.id,title:set.title,source:set.source,...actual};const filters={search:'',passage:'',types:[],sources:[]};
  expect(matchesReading(item,{...filters,types:['Multiple Choice']})).toBe(false);expect(matchesReading(item,{...filters,passage:'Passage 1'})).toBe(false);
  expect(matchesReading(item,{...filters,sources:['Unknown source']})).toBe(false);expect(matchesReading(item,{...filters,search:'garden',types:['Short Answer']})).toBe(true);
 });
 it('Continue reopens the same saved attempt without creating a duplicate',async()=>{const h=setup();const owner=h.fixture.users[0];const set=h.fixture.questionBank[0];const access=h.createAccess(()=>({userId:owner.id,role:'student'}));
 const started=await access.repositories.attempts.start(set.id,{expectedRevision:0,operationId:'continue-library'});expect(started.ok).toBe(true);if(!started.ok)throw new Error('Start failed');const id=started.value.value.id;
 const questionId=set.sections![0].groups[0].questions[0].id;const saved=await access.repositories.attempts.saveAnswers(id,[{questionId,value:'2024',updatedAt:1}],{expectedRevision:started.value.revision,operationId:'continue-save'});expect(saved.ok).toBe(true);
 const v=h.open(owner,`/workspace/student/practice/reading?set=${encodeURIComponent(set.id)}`,<RepositoryPracticePage/>);try{fireEvent.click(await screen.findByRole('button',{name:'Continue'}));expect(await screen.findByRole('textbox',{name:'Answer 1'})).toHaveValue('2024');expect(h.persisted().attempts.map(a=>a.id)).toEqual([id]);}finally{v.unmount();h.storage.dispose();}
 });
});


it('denies attempt creation by an anonymous repository caller', async()=>{
  const h=setup();try {
    const access=h.createAccess(()=>null);
    const result=await access.repositories.attempts.start(h.fixture.questionBank[0].id,{expectedRevision:0,operationId:'anonymous-attempt-denied'});
    expect(result.ok).toBe(false);
    expect(h.persisted().attempts).toEqual([]);
  }finally{h.storage.dispose();}
});
