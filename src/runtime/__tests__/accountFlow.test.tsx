import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { loginDestination } from '../../services/auth/loginDestination';
import { isDevelopmentOrigin } from '../developmentMode';
import { AccountFlowPreview } from '../AccountFlowGate';

describe('account navigation and development origin', () => {
  it('retains only same-role internal return locations, including attempt queries', () => {
    expect(loginDestination('student', { pathname: '/workspace/student/practice/reading', search: '?attempt=a' })).toBe('/workspace/student/practice/reading?attempt=a');
    for (const pathname of ['/workspace/admin', '//example.com', '/workspace/student/../admin', '/workspace/student%2f..', '/workspace/studentx']) expect(loginDestination('student', { pathname })).toBe('/workspace/student');
  });
  it('recognizes only the two explicitly supported origins', () => {
    expect(isDevelopmentOrigin('http://localhost:5190')).toBe(true); expect(isDevelopmentOrigin('http://localhost:3000')).toBe(true);
    for (const origin of ['http://localhost:5173','http://127.0.0.1:3000','https://localhost:3000']) expect(isDevelopmentOrigin(origin)).toBe(false);
  });
  it('shows honest non-activation and a local evidence draft', async () => {
    const result = render(<MemoryRouter><AccountFlowPreview path="/verify"/></MemoryRouter>);
    expect(screen.getByText(/No account has been activated/)).toBeInTheDocument(); result.unmount();
    render(<MemoryRouter><AccountFlowPreview path="/apply"/></MemoryRouter>);
    expect(screen.getByText('Certificate or evidence')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button',{name:'Save application draft'})).toBeEnabled());
  });
  it('validates recovery without claiming to send email', () => {
    render(<MemoryRouter><AccountFlowPreview path="/forgot-password"/></MemoryRouter>);
    fireEvent.change(screen.getByLabelText('Email address'), {target:{value:'sample@example.test'}});
    fireEvent.submit(screen.getByRole('button',{name:'Validate form'}).closest('form')!);
    expect(screen.getByRole('status')).toHaveTextContent('No reset email was sent.');
  });
});
