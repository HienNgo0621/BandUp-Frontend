import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AboutPage } from '../PublicPages';
import { ContactPage, contactDraftText } from '../ContactPage';
describe('public community pages',()=>{
 it('has one visible primary story heading and distinct help links',()=>{render(<MemoryRouter><AboutPage/></MemoryRouter>);expect(screen.getByRole('heading',{level:1,name:'Our story'})).toBeInTheDocument();expect(screen.getByRole('link',{name:'Apply to volunteer'})).toHaveAttribute('href','/apply');expect(screen.getByRole('link',{name:'Send a suggestion'})).toHaveAttribute('href','/contact');expect(screen.getByText('Sample content')).toBeInTheDocument();});
 it('builds a validated local draft with no delivery claim',()=>{expect(contactDraftText({name:'Example',email:'person@example.test',topic:'General question',message:'Hello'})).toContain('not sent');expect(()=>contactDraftText({name:' ',email:'person@example.test',topic:'General question',message:'Hello'})).toThrow();});
 it('does not discard the message when a download fails',()=>{render(<MemoryRouter><ContactPage/></MemoryRouter>);const original=URL.createObjectURL;URL.createObjectURL=vi.fn(()=>{throw new Error('Download unavailable');});try{fireEvent.change(screen.getByLabelText('Your name'),{target:{value:'Example'}});fireEvent.change(screen.getByLabelText('Email address'),{target:{value:'person@example.test'}});fireEvent.change(screen.getByLabelText('Message'),{target:{value:'Hello'}});fireEvent.submit(screen.getByRole('button',{name:'Download message'}).closest('form')!);expect(screen.getByRole('alert')).toHaveTextContent('Download unavailable');expect(screen.getByLabelText('Message')).toHaveValue('Hello');}finally{URL.createObjectURL=original;}});
});
