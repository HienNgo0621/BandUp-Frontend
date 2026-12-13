import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { PublicHeader } from '../PublicHeader';
import { AppHeader } from '../AppHeader';
import { AppLayout } from '../../../layouts/AppLayout';
import { AuthContext } from '../../../contexts/AuthContext';
import type { AppRole } from '../../../types/common';
vi.mock('../NotificationMenu', () => ({ NotificationMenu: () => <button>Notifications</button> }));


function renderHeader() { return render(<MemoryRouter><PublicHeader/></MemoryRouter>); }
describe('compact public navigation', () => {
  it('links Forum directly and keeps Mock Tests under Practice only', () => {
    renderHeader(); const nav = screen.getByRole('navigation', { name: 'Main navigation' });
    expect(within(nav).getByRole('link', { name: 'Forum' })).toHaveAttribute('href','/forum');
    expect(within(nav).queryByRole('button', { name: 'Community' })).not.toBeInTheDocument();
    expect(within(nav).queryByRole('link', { name: 'Mock Tests' })).not.toBeInTheDocument();
    fireEvent.click(within(nav).getByRole('button', { name: 'Practice' }));
    expect(within(nav).getByRole('link', { name: 'Mock Tests' })).toHaveAttribute('href','/mocks');
  });
  it('closes the Practice dropdown on Escape and returns focus', () => {
    renderHeader(); const nav=screen.getByRole('navigation',{name:'Main navigation'});
    const button=within(nav).getByRole('button',{name:'Practice'}); fireEvent.click(button);
    const link=within(nav).getByRole('link',{name:'Reading'}); link.focus(); fireEvent.keyDown(link,{key:'Escape'});
    expect(button).toHaveAttribute('aria-expanded','false'); expect(button).toHaveFocus();
  });
  it('closes the mobile menu on Escape without leaving focus in hidden content', () => {
    renderHeader(); const toggle=screen.getByRole('button',{name:'Open navigation menu'}); fireEvent.click(toggle);
    const menu=screen.getByRole('navigation',{name:'Mobile navigation'});
    const forum=within(menu).getByRole('link',{name:'Forum'}); forum.focus(); fireEvent.keyDown(forum,{key:'Escape'});
    expect(screen.queryByRole('navigation',{name:'Mobile navigation'})).not.toBeInTheDocument(); expect(toggle).toHaveFocus();
  });
});


function renderShell(role: AppRole, layout = false) {
  const user = {id:'test-user', name:'Test User', role, status:'active' as const, label:role};
  return render(<AuthContext.Provider value={{user, role, isAuthenticated:true, login:async()=>({ok:false,reason:'unavailable'}), logout:vi.fn()}}><MemoryRouter>{layout ? <AppLayout role={role}/> : <AppHeader role={role} onOpenMobileNav={vi.fn()}/>}</MemoryRouter></AuthContext.Provider>);
}
describe('v10 authenticated shell', () => {
  it('uses top navigation without a Student sidebar, preserving learning links in the avatar menu', () => {
    renderShell('student', true);
    expect(screen.queryByRole('complementary', {name:'Workspace sidebar'})).not.toBeInTheDocument();
    const trigger=screen.getByRole('button',{name:'Account menu'}); fireEvent.click(trigger);
    const nav=screen.getByRole('navigation',{name:'Account navigation'});
    for (const [label,path] of [['History','history'],['Notes','notes'],['My Account','account'],['Help Center','help']]) {
      expect(within(nav).getByRole('link',{name:label})).toHaveAttribute('href','/workspace/student/'+path);
    }
    for(const name of ['Study Plan','Band Goals','Learning Progress','My Feedback']) expect(within(nav).queryByRole('link',{name})).not.toBeInTheDocument();
    expect(within(nav).queryByRole('link',{name:'Settings'})).not.toBeInTheDocument();
    fireEvent.keyDown(within(nav).getByRole('link',{name:'Notes'}),{key:'Escape'});
    expect(trigger).toHaveFocus(); expect(screen.queryByRole('navigation',{name:'Account navigation'})).not.toBeInTheDocument();
  });
  it('keeps Forum in staff sidebar without desktop top navigation', () => {
    renderShell('teacher', true);
    expect(screen.getByRole('complementary',{name:'Workspace sidebar'})).toBeInTheDocument();
    const sidebar=screen.getByRole('complementary',{name:'Workspace sidebar'});
    expect(within(sidebar).getByRole('link',{name:'Forum'})).toHaveAttribute('href','/workspace/teacher/forum');
    expect(screen.queryByRole('banner')).not.toBeInTheDocument();
  });
  it('keeps Mock Tests inside the Student Practice dropdown', () => {
    renderShell('student'); const top=screen.getByRole('banner');
    expect(within(top).queryByRole('link',{name:'Mock Tests'})).not.toBeInTheDocument();
    fireEvent.click(within(top).getByRole('button',{name:'Practice'}));
    expect(within(top).getByRole('link',{name:'Mock Tests'})).toHaveAttribute('href','/workspace/student/mocks');
  });
});
