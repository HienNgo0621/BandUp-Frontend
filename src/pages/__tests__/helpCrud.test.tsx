import {render,screen,fireEvent,within} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {describe,it,expect,vi,afterEach} from 'vitest';
import {AuthContext} from '../../contexts/AuthContext';
import {repositoryHarness} from '../../test/repositoryHarness';
import {WorkspaceHelpPage} from '../WorkspaceSupportPages';
import {readHelp,saveHelp} from '../../data/helpStore';
import {CompactSelect} from '../../components/ui/CompactSelect';
afterEach(()=>{localStorage.removeItem('bandup:help-articles:v1');readHelp();});
describe('Help Center local authoring',()=>{
 it('adds, edits and deletes articles with confirmation and keeps the public source in sync',()=>{
  const h=repositoryHarness(),user=h.fixture.users.find(u=>u.role==='admin')!;
  const v=render(<AuthContext.Provider value={{user,role:'admin',isAuthenticated:true,login:async()=>({ok:false,reason:'unavailable'}),logout:vi.fn()}}><MemoryRouter><WorkspaceHelpPage admin/></MemoryRouter></AuthContext.Provider>);
  try{
   fireEvent.click(screen.getByRole('button',{name:/Add article/}));const d=screen.getByRole('dialog',{name:'Add article'});
   fireEvent.change(within(d).getByRole('textbox',{name:'Question'}),{target:{value:'Can I review my essay?'}});
   fireEvent.change(within(d).getByRole('textbox',{name:'Answer'}),{target:{value:'Open your Forum post.'}});
   fireEvent.click(within(d).getByRole('button',{name:'Save article'}));expect(readHelp().some(a=>a.question==='Can I review my essay?')).toBe(true);
   fireEvent.click(screen.getByRole('button',{name:'Edit Can I review my essay?'}));const edit=screen.getByRole('dialog',{name:'Edit article'});
   fireEvent.change(within(edit).getByRole('textbox',{name:'Answer'}),{target:{value:'Open practice history.'}});
   fireEvent.click(within(edit).getByRole('button',{name:'Save article'}));expect(readHelp().find(a=>a.question==='Can I review my essay?')?.answer).toBe('Open practice history.');
   fireEvent.click(screen.getByRole('button',{name:'Delete Can I review my essay?'}));let del=screen.getByRole('dialog',{name:'Delete article?'});
   fireEvent.click(within(del).getByRole('button',{name:'Cancel'}));expect(readHelp().some(a=>a.question==='Can I review my essay?')).toBe(true);
   fireEvent.click(screen.getByRole('button',{name:'Delete Can I review my essay?'}));del=screen.getByRole('dialog',{name:'Delete article?'});fireEvent.click(within(del).getByRole('button',{name:'Delete article'}));expect(readHelp().some(a=>a.question==='Can I review my essay?')).toBe(false);
   expect(saveHelp(h.fixture.users[0],{kind:'delete',id:readHelp()[0].id},readHelp())).toMatch(/Only active administrators/);
  }finally{v.unmount();h.storage.dispose();}
 });
 it('retains native change semantics when choosing from the desktop dropdown',()=>{
  const change=vi.fn();render(<CompactSelect aria-label="Sort" defaultValue="one" onChange={e=>change(e.target.value)}><option value="one">One</option><option value="two">Two</option></CompactSelect>);
  fireEvent.mouseDown(screen.getByRole('combobox',{name:'Sort'}),{button:0});const popup=document.querySelector('.bu-select-popover')!;expect(popup).not.toBeNull();
  fireEvent.click(within(popup as HTMLElement).getByText('Two'));expect(change).toHaveBeenCalledWith('two');expect(screen.getByRole('combobox',{name:'Sort'})).toHaveValue('two');
 });
});
