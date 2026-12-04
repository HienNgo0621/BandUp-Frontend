import { useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AuthLayout } from '../components/layout/AuthLayout';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { PasswordField } from '../components/ui/PasswordField';
import { useAuth } from '../hooks/useAuth';
import type { DevelopmentAccounts } from '../runtime/developmentAccounts';

export function StudentRegistrationForm({ accounts, verification = false }: { accounts: DevelopmentAccounts; verification?: boolean }) {
  const { user } = useAuth(); const navigate = useNavigate(); const location = useLocation();
  const [first, setFirst] = useState(''), [last, setLast] = useState('');
  const [email, setEmail] = useState(() => {
    const value = (location.state as { email?: unknown } | null)?.email;
    return verification && typeof value === 'string' ? value : '';
  });
  const [password, setPassword] = useState(''), [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const pending = useRef(false);
  async function submit(e: FormEvent) {
    e.preventDefault(); if (pending.current || user) return; setError('');
    if (!verification && password !== confirm) { setError('Passwords do not match.'); return; }
    pending.current = true; setBusy(true);
    try {
      if (verification) { await accounts.activate(email, password); navigate('/login', { replace: true }); }
      else { await accounts.register({ first, last, email, password }); navigate('/verify', { state: { email: email.trim().toLowerCase() }, replace: true }); }
    } catch (err) { setError(err instanceof Error ? err.message : 'Unable to complete this action.'); }
    finally { setPassword(''); setConfirm(''); pending.current = false; setBusy(false); }
  }
  return <AuthLayout eyebrow={verification ? 'Account activation' : 'Student registration'} title={verification ? 'Activate your test account' : 'Create your learner account'} description={verification ? 'Confirm your registration using your email and password.' : 'Join BandUp to practise IELTS and save your progress.'}>
    {user ? <p className="auth-notice">Sign out before creating or activating another account.</p> : <form className="auth-form" onSubmit={submit}>
      {!verification && <div className="contact-fields"><Input label="First name" value={first} onChange={e=>setFirst(e.target.value)} required disabled={busy} autoComplete="given-name"/><Input label="Last name" value={last} onChange={e=>setLast(e.target.value)} required disabled={busy} autoComplete="family-name"/></div>}
      <Input label="Email address" type="email" value={email} onChange={e=>setEmail(e.target.value)} required disabled={busy} autoComplete="email"/>
      <PasswordField label="Password" value={password} onChange={e=>setPassword(e.target.value)} required disabled={busy} autoComplete={verification ? 'current-password' : 'new-password'} helperText={verification ? undefined : 'At least 8 characters, including a letter and a number.'}/>
      {!verification && <PasswordField label="Confirm password" value={confirm} onChange={e=>setConfirm(e.target.value)} required disabled={busy} autoComplete="new-password"/>}
      {error && <p className="auth-error" role="alert">{error}</p>}
      <Button type="submit" busy={busy}>{verification ? 'Activate test account' : 'Create test account'}</Button>
      <p className="auth-smallprint">{verification ? 'Local activation only. This does not verify email ownership.' : 'Use sample details only. Your test account is saved in this browser; no email is sent.'}</p>
    </form>}
    <div className="auth-link-row"><Link to="/login">{verification ? 'Back to log in' : 'Already have an account? Log in'}</Link>{!verification && <Link to="/verify">Activate an existing test account</Link>}</div>
    <Link className="text-link" to="/signup">Back to sign up</Link>
  </AuthLayout>;
}
