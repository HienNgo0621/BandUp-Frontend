import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../../contexts/AuthContext';
import { AccountSecurityContext } from '../../runtime/AccountSecurityContext';
import { AccountSecurityPanel } from '../../components/account/AccountSecurityPanel';
const user={id:'test',name:'Sample User',role:'student' as const,status:'active' as const,label:'Student'};
function open(changePassword:(current:string,next:string)=>Promise<void>){return render(<MemoryRouter><AuthContext.Provider value={{user,role:'student',isAuthenticated:true,login:async()=>({ok:false,reason:'unavailable'}),logout:vi.fn()}}><AccountSecurityContext.Provider value={{changePassword}}><AccountSecurityPanel/></AccountSecurityContext.Provider></AuthContext.Provider></MemoryRouter>);}
function fields(confirm='Updated123!'){fireEvent.click(screen.getByRole('button',{name:'Change password'}));for(const [label,value] of [['Current password','Current123!'],['New password','Updated123!'],['Confirm new password',confirm]])fireEvent.change(screen.getByLabelText(label,{exact:true}),{target:{value}});}
describe('Settings password form',()=>{
 it('does not dispatch mismatched passwords and keeps password fields independent',()=>{const change=vi.fn(async()=>{});open(change);fields('Mismatch123!');fireEvent.click(screen.getByRole('button',{name:'Show new password'}));expect(screen.getByLabelText('New password',{exact:true})).toHaveAttribute('type','text');expect(screen.getByLabelText('Current password',{exact:true})).toHaveAttribute('type','password');fireEvent.click(screen.getByRole('button',{name:'Update password'}));expect(screen.getByRole('alert')).toHaveTextContent('do not match');expect(change).not.toHaveBeenCalled();});
 it('reports success only after the operation completes',async()=>{const change=vi.fn(async()=>{});open(change);fields();fireEvent.click(screen.getByRole('button',{name:'Update password'}));await waitFor(()=>expect(screen.getByRole('status')).toHaveTextContent('Password updated'));expect(screen.getByRole('status')).toHaveClass('feedback-success');expect(change).toHaveBeenCalledWith('Current123!','Updated123!');expect(screen.queryByLabelText('Current password')).not.toBeInTheDocument();});
 it('reports real failure and never shows success',async()=>{open(async()=>{throw new Error('Current password is incorrect.');});fields();fireEvent.click(screen.getByRole('button',{name:'Update password'}));expect(await screen.findByRole('alert')).toHaveTextContent('incorrect');expect(screen.getByRole('alert')).toHaveClass('feedback-error');expect(screen.queryByText(/Password updated/)).not.toBeInTheDocument();});
});
