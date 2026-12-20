import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../../contexts/AuthContext';
import { DevelopmentApplicationContext } from '../../runtime/DevelopmentApplicationContext';
import type { DevelopmentApplications, ApplicationReceipt } from '../../runtime/developmentApplications';
import { LoginPage } from '../LoginPage';
import { ApplicantStatusPage } from '../ApplicantStatusPage';
import { ToastProvider } from '../../components/ui/Toast';
import type { AuthContextValue } from '../../types/auth';
const pending:ApplicationReceipt={status:'pending',submittedAt:1};
function open(path='/login',status=vi.fn(async (_email:string,_password:string):Promise<ApplicationReceipt>=>pending)) {
  const login=vi.fn<AuthContextValue['login']>(async()=>({ok:false,reason:'pending'}));
  const applications:DevelopmentApplications={status,submit:vi.fn(async()=>{}),evidence:vi.fn(async()=>[])};
  render(<ToastProvider><AuthContext.Provider value={{user:null,role:'guest',isAuthenticated:false,login,logout:vi.fn()}}><DevelopmentApplicationContext.Provider value={applications}><MemoryRouter initialEntries={[path]}><Routes><Route path="/login" element={<LoginPage/>}/><Route path="/application-status" element={<ApplicantStatusPage/>}/></Routes></MemoryRouter></DevelopmentApplicationContext.Provider></AuthContext.Provider></ToastProvider>);
  return {login,status};
}
function credentials(){fireEvent.change(screen.getByLabelText('User ID or email'),{target:{value:'teacher@example.test'}});fireEvent.change(screen.getByLabelText('Password',{exact:true}),{target:{value:'Teacher123!'}});}
describe('application status inside the login form',()=>{
  it('uses the same credentials, not a second form, and does not sign in during lookup',async()=>{const f=open();credentials();fireEvent.click(screen.getByRole('button',{name:'Check application status'}));expect(await screen.findByText('Pending review')).toBeInTheDocument();expect(f.status).toHaveBeenCalledWith('teacher@example.test','Teacher123!');expect(f.login).not.toHaveBeenCalled();expect(screen.getAllByLabelText('Password',{exact:true})).toHaveLength(1);fireEvent.change(screen.getByLabelText('User ID or email'),{target:{value:'other@example.test'}});expect(screen.queryByText('Pending review')).not.toBeInTheDocument();});
  it('shows an authorized pending receipt automatically after a pending login',async()=>{const f=open();credentials();fireEvent.submit(screen.getByRole('button',{name:'Log in'}).closest('form')!);expect(await screen.findByText('Pending review')).toBeInTheDocument();expect(f.login).toHaveBeenCalledTimes(1);expect(f.status).toHaveBeenCalledTimes(1);});
  it('shows no receipt for invalid credentials and permits retry',async()=>{const status=vi.fn(async (_e:string,_p:string):Promise<ApplicationReceipt>=>{throw Error('denied');});open('/login',status);credentials();fireEvent.click(screen.getByRole('button',{name:'Check application status'}));expect(await screen.findByRole('alert')).toHaveTextContent('Unable to check');expect(screen.queryByText('Pending review')).not.toBeInTheDocument();await waitFor(()=>expect(screen.getByRole('button',{name:'Check application status'})).toBeEnabled());});
  it('redirects the old application URL to the single login form',async()=>{open('/application-status');expect(await screen.findByRole('heading',{name:'Welcome back'})).toBeInTheDocument();expect(screen.getAllByLabelText('Password',{exact:true})).toHaveLength(1);});
});
