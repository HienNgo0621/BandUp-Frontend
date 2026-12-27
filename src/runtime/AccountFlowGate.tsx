import {ApiTeacherApplication,ApiApplicationStatus,ApiPasswordRecovery} from '../pages/ApiAccountFlows';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { AuthLayout } from '../components/layout/AuthLayout';
import { Input } from '../components/ui/Input';
import { PasswordField } from '../components/ui/PasswordField';
import { TeacherApplicationDraft } from '../pages/TeacherApplicationDraft';
import { Button } from '../components/ui/Button';
import { developmentRequested } from './developmentMode';
import { useDevelopmentAccounts } from './DevelopmentAccountContext';
import { StudentRegistrationForm } from '../pages/StudentRegistrationForm';
import { ApplicantStatusPage } from '../pages/ApplicantStatusPage';
import { useDevelopmentApplications } from './DevelopmentApplicationContext';
import { useAuth } from '../hooks/useAuth';
import { ROLE_BASE_PATH } from '../data/navigation';

// Preview-only fallback; local Student registration is routed through the development account service.
export function AccountFlowPreview({ path }: { path: string }) {
  const teacher = path === '/apply';
  const recovery = path === '/forgot-password';
  const [notice, setNotice] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  if (teacher) return <TeacherApplicationDraft/>;
  if (path === '/verify') return <AuthLayout eyebrow="Email verification" title="Email verification result" description="Account activation requires a valid email verification token."><div className="auth-notice" role="status">Email verification is not connected. No account has been activated.</div><Link className="btn b1" to="/login">Back to log in</Link><Link className="text-link" to="/signup">Back to sign up</Link></AuthLayout>;
  if (path === '/application-status') return <AuthLayout eyebrow="Application status" title="Application status" description="Review your submitted application."><div className="auth-notice">Applicant identity verification is not connected. No application status can be retrieved here.</div><Link className="btn b4" to="/apply">Back to application</Link></AuthLayout>;
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(''); setNotice('');
    if (!recovery) {
      if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) { setError('Use at least 8 characters, including a letter and a number.'); return; }
      if (password !== confirm) { setError('Passwords do not match.'); return; }
      setPassword(''); setConfirm('');
    }
    setNotice(recovery ? 'The form is valid. No reset email was sent.' : 'The form is valid. No account was created or verification email sent.');
  }
  return <AuthLayout eyebrow={recovery ? 'Account recovery' : 'Student registration'} title={recovery ? 'Forgot your password?' : 'Create a Student account'} description={recovery ? 'Enter an email address to check the recovery form.' : 'Account registration is currently unavailable.'}>
    <form className="auth-form" onSubmit={submit}>
      {!recovery && <div className="contact-fields"><Input placeholder="e.g. Alex" label="First name" autoComplete="off" required/><Input placeholder="e.g. Nguyen" label="Last name" autoComplete="off" required/></div>}
      <Input label="Email address" type="email" placeholder="you@example.com" autoComplete="off" required/>
      {!recovery && <><PasswordField placeholder="Create a password" label="Password" autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} required/><PasswordField placeholder="Re-enter your password" label="Confirm password" autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)} required/></>}
      {error && <p className="auth-error" role="alert">{error}</p>}
      <Button type="submit">Validate form</Button>
      {notice && <p role="status" className="auth-notice">{notice}</p>}
      {recovery&&notice&&<Link className="btn b4" to="/reset-password?preview=1">Preview reset form</Link>}
    </form><p className="auth-smallprint">The account service is unavailable. No account or email will be created.</p><Link className="text-link" to={recovery ? '/login' : '/signup'}>{recovery ? 'Back to log in' : 'Back to sign up'}</Link>
  </AuthLayout>;
}
export function AccountFlowGate({ children }: { children: ReactNode }) {
  const pathname = useLocation().pathname.replace(/\/+$/, '') || '/';
  const { user, register } = useAuth();
  const accounts = useDevelopmentAccounts();
  const applications = useDevelopmentApplications();
  if(register){if(pathname==='/register/student')return <StudentRegistrationForm key={pathname}/>;if(pathname==='/apply')return <ApiTeacherApplication/>;if(pathname==='/application-status')return <ApiApplicationStatus/>;if(pathname==='/forgot-password')return <ApiPasswordRecovery/>;return <AuthLayout eyebrow="Account services" title="Not available yet" description="This account service is not supported by the backend."><Link className="btn b1" to="/login">Back to log in</Link></AuthLayout>;}
  if (developmentRequested() && user) return <Navigate to={ROLE_BASE_PATH[user.role]} replace/>;
  if (developmentRequested() && applications && pathname === '/apply') return <TeacherApplicationDraft key={pathname} applications={applications}/>;
  if (developmentRequested() && applications && pathname === '/application-status') return <ApplicantStatusPage/>;
  if (developmentRequested() && accounts && (pathname === '/register/student' || pathname === '/verify')) return <StudentRegistrationForm key={pathname} accounts={accounts} verification={pathname === '/verify'}/>;
  return developmentRequested() ? <AccountFlowPreview key={pathname} path={pathname}/> : <>{children}</>;
}
