import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext } from '../../contexts/AuthContext';
import { RepositoryIntegrationProvider } from '../../contexts/RepositoryIntegrationContext';
import { repositoryHarness } from '../../test/repositoryHarness';
import type { RepositoryAccessFactory } from '../../services/repositories/revisionAccess';
import { WorkspacePage } from '../WorkspacePages';
describe('repository-backed profile route',()=>{
  it.each(['student','teacher','admin'] as const)('edits only the signed-in %s display name',async role=>{
    const h=repositoryHarness();const user=h.fixture.users.find(u=>u.role===role)!;
    const factory:RepositoryAccessFactory=resolve=>({...h.createAccess(resolve),runtimeEnabled:true});
    const view=render(<AuthContext.Provider value={{user,role,isAuthenticated:true,login:async()=>({ok:false,reason:'unavailable'}),logout:vi.fn()}}><RepositoryIntegrationProvider createAccess={factory}><MemoryRouter initialEntries={[`/workspace/${role}/account`]}><WorkspacePage role={role}/></MemoryRouter></RepositoryIntegrationProvider></AuthContext.Provider>);
    try { const name=await screen.findByLabelText('Display name');expect(name).toHaveValue(user.name);expect(screen.getByRole('heading',{name:'Security'})).toBeInTheDocument();expect(screen.getByRole('heading',{name:'Personal information'})).toBeInTheDocument();expect(screen.queryByRole('heading',{name:'Settings'})).not.toBeInTheDocument();fireEvent.change(name,{target:{value:'Updated sample name'}});fireEvent.click(screen.getByRole('button',{name:'Save changes'}));await waitFor(()=>expect(h.persisted().users.find(u=>u.id===user.id)?.name).toBe('Updated sample name'));expect(await screen.findByText('Profile saved.')).toBeInTheDocument();expect(h.persisted().users.filter(u=>u.id!==user.id)).toEqual(h.fixture.users.filter(u=>u.id!==user.id)); } finally {view.unmount();h.storage.dispose();}
  });
});
