import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AuthLayout } from '../components/layout/AuthLayout';
import { Button } from '../components/ui/Button';
import { Feedback } from '../components/ui/Feedback';
import { Input } from '../components/ui/Input';
import { PasswordField } from '../components/ui/PasswordField';
import { Icon } from '../components/ui/Icon';
import { useAuth } from '../hooks/useAuth';
import { loginDestination } from '../services/auth/loginDestination';
import { useDevelopmentApplications } from '../runtime/DevelopmentApplicationContext';
import type { ApplicationReceipt } from '../runtime/developmentApplications';
import { ApplicationStatusCard } from '../components/auth/ApplicationStatusCard';
import { apiAuthErrorMessage } from '../services/auth/apiAuthService';
import type { DomainError } from '../services/domain/contracts';

export function LoginPage() {
  const { user, login, register } = useAuth();
  const applications = useDevelopmentApplications();
  const location = useLocation();
  const navigate = useNavigate();
  const state = location.state as { from?: unknown; applicationEmail?: unknown; applicationSubmitted?: unknown } | null;
  const [identifier, setIdentifier] = useState(() => applications && state?.applicationSubmitted === true && typeof state.applicationEmail === 'string' ? state.applicationEmail : '');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [backendError, setBackendError] = useState<DomainError | null>(null);
  const [receipt, setReceipt] = useState<ApplicationReceipt | null>(null);
  const [busy, setBusy] = useState<'login' | 'status' | null>(null);
  const [submitted, setSubmitted] = useState(() => !!applications && state?.applicationSubmitted === true);
  const [statusUnavailable, setStatusUnavailable] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const pending = useRef(false);
  const active = useRef(false);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  const from = state?.from;
  if (user) return <Navigate to={loginDestination(user.role, from)} replace/>;

  function edited() { setReceipt(null); setError(''); setBackendError(null); setSubmitted(false); }
  function start(kind: 'login' | 'status') {
    if (pending.current) return false;
    pending.current = true; setBusy(kind); setError(''); setBackendError(null); setReceipt(null); setSubmitted(false); return true;
  }
  function finish() { pending.current = false; if (active.current) setBusy(null); }
  async function checkStatus() {
    if (register && !applications) { setStatusUnavailable(true); return; }
    if (!applications || pending.current || !form.current?.reportValidity()) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier.trim())) { setReceipt(null); setError('Enter the email address used in your teacher application.'); return; }
    if (!start('status')) return;
    try {
      const value = await applications.status(identifier, password);
      if (active.current) setReceipt(value);
    } catch { if (active.current) setError('Unable to check your application. Check your email and password, or try again.'); }
    finally { finish(); }
  }
  async function signIn() {
    if (!start('login')) return;
    try {
      const result = await login(identifier, password);
      if (!active.current) return;
      if (result.ok) { navigate(loginDestination(result.user.role, from), { replace: true }); return; }
      if (result.error) { setBackendError(result.error); return; }
      // Pending Student accounts keep their normal verification message. For a
      // verified Teacher applicant, show their own receipt without another click.
      if (result.reason === 'pending' && applications && identifier.includes('@')) {
        try {
          const value = await applications.status(identifier, password);
          if (active.current) setReceipt(value);
          return;
        } catch { /* No applicant receipt: keep the ordinary pending message. */ }
      }
      if (active.current) setError(result.reason === 'blocked' ? 'This account has been blocked. Please contact support.' : result.reason === 'pending' ? 'Your account is not active yet. Complete verification or wait for the application decision.' : result.reason === 'unavailable' ? 'This browser could not save your session.' : 'The email or user ID and password do not match.');
    } catch { if (active.current) setError('Unable to log in. Please try again.'); }
    finally { finish(); }
  }
  const statusEntry = !!applications && new URLSearchParams(location.search).get('view') === 'application-status';
  const fields = backendError?.backend?.details;
  return <AuthLayout eyebrow="BandUp IELTS" title="Welcome back" description="Log in to continue your IELTS journey.">
    {submitted ? <Feedback tone="success">Application received. Enter your password to check its status below.</Feedback> : statusEntry && !receipt && <p className="auth-smallprint">Applied as a teacher? Enter your application email and password, then select Check application status.</p>}
    <form ref={form} className="auth-form" onSubmit={event=>{event.preventDefault();void signIn();}}>
      <Input label={register ? 'Email address' : 'User ID or email'} type={register ? 'email' : undefined} maxLength={register ? 255 : undefined} error={fields?.find(field => field.path === 'email')?.message} value={identifier} onChange={event=>{setIdentifier(event.target.value);edited();}} autoComplete="username" required disabled={busy!==null}/>
      <PasswordField label="Password" maxLength={register ? 128 : undefined} error={fields?.find(field => field.path === 'password')?.message} value={password} onChange={event=>{setPassword(event.target.value);edited();}} autoComplete="current-password" required disabled={busy!==null}/>
      {error && <Feedback tone="error">{error}</Feedback>}
      {backendError && <Feedback tone="error">{apiAuthErrorMessage(backendError)}</Feedback>}
      <Button type="submit" busy={busy==='login'} disabled={busy!==null}>Log in</Button>
    </form>
    <div className="auth-link-row"><Link to="/signup">Create an account</Link><Link to="/forgot-password">Forgot password?</Link></div>
    {(applications || register) && <div className="login-application-entry"><span>Applied as a teacher?</span><button type="button" className="login-application-link" disabled={busy!==null} onClick={()=>void checkStatus()}><Icon name="file-check" size={17}/>{busy==='status'?'Checking application…':'Check application status'}</button></div>}
    {register && (statusUnavailable || new URLSearchParams(location.search).get('view')==='application-status') && <Feedback tone="info">Application status is unavailable in API mode.</Feedback>}
    {receipt && <ApplicationStatusCard receipt={receipt}/>}
  </AuthLayout>;
}
