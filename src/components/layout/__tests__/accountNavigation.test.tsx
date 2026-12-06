import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { PublicHeader } from '../PublicHeader';
import { AuthLayout } from '../AuthLayout';
describe('approved account navigation',()=>{
  it('has direct About and Contact links on desktop and mobile',()=>{
    render(<MemoryRouter><PublicHeader/></MemoryRouter>); const nav=screen.getByRole('navigation',{name:'Main navigation'});
    expect(within(nav).getByRole('link',{name:'About'})).toHaveAttribute('href','/about'); expect(within(nav).getByRole('link',{name:'Contact'})).toHaveAttribute('href','/contact');
    expect(within(nav).queryByRole('button',{name:'About'})).not.toBeInTheDocument();
    expect(screen.getByRole('link',{name:'Log in'})).toHaveClass('public-login-action');
    expect(within(nav).queryByRole('link',{name:'Help Center'})).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:'Open navigation menu'})); const mobile=screen.getByRole('navigation',{name:'Mobile navigation'});
    expect(within(mobile).getByRole('link',{name:'About'})).toHaveAttribute('href','/about'); expect(within(mobile).getByRole('link',{name:'Contact'})).toHaveAttribute('href','/contact');
    expect(within(mobile).queryByRole('link',{name:'Help Center'})).not.toBeInTheDocument();
  });
  it('does not render a redundant back-to-home link in the account card',()=>{
    render(<MemoryRouter><AuthLayout eyebrow="Account" title="Log in" description="Welcome"><p>Form</p></AuthLayout></MemoryRouter>); expect(screen.queryByText(/Back to home/i)).not.toBeInTheDocument();
  });
});
