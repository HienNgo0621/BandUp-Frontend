import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { PasswordField } from '../../components/ui/PasswordField';
import { TeacherApplicationDraft } from '../../pages/TeacherApplicationDraft';
import { validateEvidence, type ApplicationDraft, type ApplicationDraftStore } from '../../services/auth/applicationDraft';

describe('account controls and local application draft', () => {
  it('toggles each password independently, inside its input wrapper', () => {
    render(<><PasswordField label="Password" defaultValue="example"/><PasswordField label="Confirm password" defaultValue="example"/></>);
    const inputs = [screen.getByLabelText('Password', {exact:true}), screen.getByLabelText('Confirm password', {exact:true})];
    const toggles = [screen.getByRole('button', {name:'Show password'}), screen.getByRole('button', {name:'Show confirm password'})];
    expect(toggles[0].closest('.input-control-wrap')).toContainElement(inputs[0]);
    fireEvent.click(toggles[0]); expect(inputs[0]).toHaveAttribute('type','text'); expect(inputs[1]).toHaveAttribute('type','password');
    fireEvent.click(screen.getByRole('button',{name:'Hide password'})); expect(inputs[0]).toHaveAttribute('type','password');
  });
  it('rejects unsupported extension, MIME, empty and oversized files', () => {
    expect(validateEvidence(new File(['x'],'test.pdf',{type:'application/pdf'}))).toBeNull();
    expect(validateEvidence(new File(['x'],'test.exe',{type:'application/pdf'}))).not.toBeNull();
    expect(validateEvidence(new File(['x'],'test.pdf',{type:'image/png'}))).not.toBeNull();
    expect(validateEvidence(new File([],'test.pdf',{type:'application/pdf'}))).not.toBeNull();
    expect(validateEvidence(new File([new Uint8Array(5*1024*1024+1)],'test.pdf',{type:'application/pdf'}))).not.toBeNull();
  });
  it('selects, saves, restores and removes actual File objects without saving passwords', async () => {
    let saved: ApplicationDraft | null = null;
    const store: ApplicationDraftStore = { load: async()=>saved, save: vi.fn(async d=>{saved=d;}), clear:vi.fn(async()=>{saved=null;}) };
    const open=()=>render(<MemoryRouter><TeacherApplicationDraft store={store}/></MemoryRouter>);
    const view=open(); await waitFor(()=>expect(screen.getByRole('button',{name:'Save application draft'})).toBeEnabled());
    for(const [label,value] of [['First name','Test'],['Last name','Applicant'],['Email address','test@example.test'],['Qualifications','Sample'],['Password','Password123'],['Confirm password','Password123']]) fireEvent.change(screen.getByLabelText(label,{exact:true}),{target:{value}});
    const file=new File(['sample'],'certificate.pdf',{type:'application/pdf'});
    const picker=view.container.querySelector('input[type=file]')!;
    fireEvent.change(picker,{target:{files:[file]}}); expect(screen.getByText('certificate.pdf')).toBeInTheDocument();
    fireEvent.submit(screen.getByRole('button',{name:'Save application draft'}).closest('form')!);
    expect(await screen.findByText(/No application was submitted to Admin/)).toBeInTheDocument();
    expect(store.save).toHaveBeenCalledWith({first:'Test',last:'Applicant',email:'test@example.test',qualification:'Sample',files:[file]});
    view.unmount(); open(); expect(await screen.findByText('certificate.pdf')).toBeInTheDocument();
    expect(screen.getByLabelText('Password',{exact:true})).toHaveValue('');
    fireEvent.click(screen.getByRole('button',{name:'Remove certificate.pdf'})); expect(screen.queryByText('certificate.pdf')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:'Clear local draft'})); expect(await screen.findByText('Local draft and evidence removed.')).toBeInTheDocument(); expect(saved).toBeNull();
  });
  it('retains selection and does not show success if local saving fails', async () => {
    const file=new File(['sample'],'certificate.pdf',{type:'application/pdf'});
    const store: ApplicationDraftStore={load:async()=>({first:'Test',last:'Applicant',email:'test@example.test',qualification:'Sample',files:[file]}),save:async()=>{throw Error('quota');},clear:async()=>{}};
    render(<MemoryRouter><TeacherApplicationDraft store={store}/></MemoryRouter>);
    await screen.findByText('certificate.pdf'); fireEvent.submit(screen.getByRole('button',{name:'Save application draft'}).closest('form')!);
    expect(await screen.findByText(/Unable to save the local draft/)).toBeInTheDocument(); expect(screen.getByText('certificate.pdf')).toBeInTheDocument();
    expect(screen.queryByText(/Draft and evidence saved/)).not.toBeInTheDocument();
  });
});
