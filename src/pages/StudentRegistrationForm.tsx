import { useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AuthLayout } from '../components/layout/AuthLayout';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { PasswordField } from '../components/ui/PasswordField';
import { useAuth } from '../hooks/useAuth';
import type { DevelopmentAccounts } from '../runtime/developmentAccounts';
import { Feedback } from '../components/ui/Feedback';
import { apiAuthErrorMessage } from '../services/auth/apiAuthService';
import { loginDestination } from '../services/auth/loginDestination';
import type { DomainError } from '../services/domain/contracts';

export function StudentRegistrationForm({ accounts, verification = false }: { accounts?: DevelopmentAccounts; verification?: boolean }) {
  const { user, register } = useAuth(); const navigate = useNavigate(); const location = useLocation();
  const [first, setFirst] = useState(''), [last, setLast] = useState('');
  const [email, setEmail] = useState(() => {
    const value = (location.state as { email?: unknown } | null)?.email;
    return verification && typeof value === 'string' ? value : '';
  });
  const [password, setPassword] = useState(''), [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [backendError, setBackendError] = useState<DomainError | null>(null);
  const [created, setCreated] = useState(false);
  const pending = useRef(false);
  if (register && user) return <Navigate to={loginDestination(user.role, null)} replace/>;

  async function submit(e: FormEvent) {
    e.preventDefault(); if (pending.current || user || created) return; setError(''); setBackendError(null);
    if (register && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setError('Enter a valid email address.'); return; }
    if (!verification && password !== confirm) { setError('Passwords do not match.'); return; }
    const displayName=[first.trim(),last.trim()].filter(Boolean).join(' ');
    if (register && displayName.length>100) { setError('Enter a combined name of up to 100 characters.'); return; }
    pending.current = true; setBusy(true);
    try {
      if (register) {
        const result = await register(email, password, displayName);
        if (!result.ok) { setCreated(result.created); setBackendError(result.error); }
      } else if (accounts && verification) { await accounts.activate(email, password); navigate('/login', { replace: true }); }
      else if (accounts) { await accounts.register({ first, last, email, password }); navigate('/verify', { state: { email: email.trim().toLowerCase() }, replace: true }); }
    } catch (err) { setError(err instanceof Error ? err.message : 'Unable to complete this action.'); }
    finally { setPassword(''); setConfirm(''); pending.current = false; setBusy(false); }
  }
  const fields = backendError?.backend?.details;
  return <AuthLayout eyebrow={verification ? 'Account activation' : 'Student registration'} title={verification ? 'Activate your test account' : 'Create your learner account'} description={verification ? 'Confirm your registration using your email and password.' : 'Join BandUp to practise IELTS and save your progress.'}>
    {created ? <><Feedback tone="warning">Your account was created. Automatic sign-in failed. {backendError && apiAuthErrorMessage(backendError)}</Feedback><Link className="btn b1" to="/login" replace>Go to log in</Link></> : user ? <p className="auth-notice">Sign out before creating or activating another account.</p> : <form className="auth-form" onSubmit={submit}>
      {!verification && <div className="contact-fields"><Input label="First name" value={first} onChange={e=>setFirst(e.target.value)} required={!register} disabled={busy} autoComplete="given-name"/><Input label="Last name" value={last} onChange={e=>setLast(e.target.value)} required={!register} disabled={busy} autoComplete="family-name"/></div>}
      <Input label="Email address" type="email" value={email} onChange={e=>setEmail(e.target.value)} required disabled={busy} autoComplete="email" maxLength={register ? 255 : undefined} error={fields?.find(field => field.path === 'email')?.message}/>
      <PasswordField label="Password" value={password} onChange={e=>setPassword(e.target.value)} required disabled={busy} autoComplete={verification ? 'current-password' : 'new-password'} minLength={register ? 8 : undefined} maxLength={register ? 128 : undefined} error={fields?.find(field => field.path === 'password')?.message} helperText={register ? '8 to 128 characters.' : verification ? undefined : 'At least 8 characters, including a letter and a number.'}/>
      {!verification && <PasswordField label="Confirm password" value={confirm} onChange={e=>setConfirm(e.target.value)} required disabled={busy} autoComplete="new-password"/>}
      {error && <p className="auth-error" role="alert">{error}</p>}
      {backendError && <Feedback tone="error">{apiAuthErrorMessage(backendError)}</Feedback>}
      <Button type="submit" busy={busy}>{register ? 'Create account' : verification ? 'Activate test account' : 'Create test account'}</Button>
      <p className="auth-smallprint">{register ? 'First and last names are optional. Together they form your display name.' : verification ? 'Local activation only. This does not verify email ownership.' : 'Use sample details only. Your test account is saved in this browser; no email is sent.'}</p>
    </form>}
    {!created && <div className="auth-link-row"><Link to="/login">{verification ? 'Back to log in' : 'Already have an account? Log in'}</Link>{!register && !verification && <Link to="/verify">Activate an existing test account</Link>}</div>}
    <Link className="text-link" to="/signup">Back to sign up</Link>
  </AuthLayout>;
}
