import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../../contexts/AuthContext';
import { RepositoryIntegrationProvider } from '../../contexts/RepositoryIntegrationContext';
import { repositoryHarness } from '../../test/repositoryHarness';
import type { RepositoryAccessFactory } from '../../services/repositories/revisionAccess';
import { prepareAvatar } from '../../services/profile/prepareAvatar';
import { WorkspacePage } from '../WorkspacePages';
vi.mock('../../services/profile/prepareAvatar',()=>({prepareAvatar:vi.fn()}));
const photo='data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAAIAAgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDyiiiisT5Y/9k=';
describe('My Account photo editor',()=>{
  it('previews a photo without committing, saves it explicitly, then removes it',async()=>{
    const h=repositoryHarness();const user=h.fixture.users.find(u=>u.id==='fixture:student:a')!;
    vi.mocked(prepareAvatar).mockResolvedValue(photo);
    const factory:RepositoryAccessFactory=resolve=>({...h.createAccess(resolve),runtimeEnabled:true});
    const view=render(<AuthContext.Provider value={{user,role:user.role,isAuthenticated:true,login:async()=>({ok:false,reason:'unavailable'}),logout:vi.fn()}}><RepositoryIntegrationProvider createAccess={factory}><MemoryRouter initialEntries={['/workspace/student/account']}><WorkspacePage role="student"/></MemoryRouter></RepositoryIntegrationProvider></AuthContext.Provider>);
    const persisted=()=>h.persisted().users.find(u=>u.id===user.id)?.profile?.avatarDataUrl;
    try{
      await screen.findByRole('button',{name:'Choose photo'});
      const file=new File(['fixture'],'avatar.jpg',{type:'image/jpeg'});
      fireEvent.change(screen.getByLabelText('Profile photo file'),{target:{files:[file]}});
      await waitFor(()=>expect(view.container.querySelector('.profile-initials img')).toHaveAttribute('src',photo));
      expect(persisted()).toBeUndefined();
      fireEvent.click(screen.getByRole('button',{name:'Cancel'}));
      await waitFor(()=>expect(view.container.querySelector('.profile-initials img')).toBeNull());
      await screen.findByRole('button',{name:'Choose photo'});
      fireEvent.change(screen.getByLabelText('Profile photo file'),{target:{files:[file]}});
      await waitFor(()=>expect(view.container.querySelector('.profile-initials img')).toHaveAttribute('src',photo));
      fireEvent.click(screen.getByRole('button',{name:'Save changes'}));
      await waitFor(()=>expect(persisted()).toBe(photo));
      expect(await screen.findByText('Profile saved.')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button',{name:'Use default avatar'}));
      expect(view.container.querySelector('.profile-initials img')).toBeNull();
      expect(persisted()).toBe(photo);
      fireEvent.click(screen.getByRole('button',{name:'Cancel'}));
      await waitFor(()=>expect(view.container.querySelector('.profile-initials img')).toHaveAttribute('src',photo));
      fireEvent.click(screen.getByRole('button',{name:'Use default avatar'}));
      fireEvent.click(screen.getByRole('button',{name:'Save changes'}));
      await waitFor(()=>expect(persisted()).toBeUndefined());
    }finally{view.unmount();h.storage.dispose();vi.mocked(prepareAvatar).mockReset();}
  });
});
