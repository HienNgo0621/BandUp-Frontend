import { useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AuthLayout } from '../components/layout/AuthLayout';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Icon } from '../components/ui/Icon';
import { PasswordField } from '../components/ui/PasswordField';
import { useAuth } from '../hooks/useAuth';
import type { DevelopmentAccounts } from '../runtime/developmentAccounts';

export function StudentRegistrationForm({ accounts, verification = false }: { accounts?: DevelopmentAccounts; verification?: boolean }) {
  const { user, register } = useAuth(); const navigate = useNavigate(); const location = useLocation();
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
    const issues=[...(!verification&&!first.trim()?['First name']:[]),...(!verification&&!last.trim()?['Last name']:[]),...(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())?['Valid email address']:[]),...(!password?['Password']:[]),...(!verification&&!confirm?['Confirm password']:[])];if(issues.length){setError('Complete: '+issues.join(', ')+'.');return;}
    if (!verification && password !== confirm) { setError('Confirm password: passwords do not match.'); return; }
    if (!verification&&(password.length<8||password.length>128||(!register&&(!/[A-Za-z]/.test(password)||!/\d/.test(password))))){setError('Password must contain at least 8 characters, a letter and a number.');return;}
    pending.current = true; setBusy(true);
    try {
      if(register){const r=await register(email,password,[first,last].map(v=>v.trim()).filter(Boolean).join(' '));if(!r.ok){setError(r.error.message+(r.created?' Account created; sign in instead.':''));return;}navigate('/workspace/student',{replace:true});return;}
      if(!accounts)throw Error('Account service unavailable.');
      if (verification) { await accounts.activate(email, password); navigate('/login', { replace: true }); }
      else { await accounts.register({ first, last, email, password }); navigate('/verify', { state: { email: email.trim().toLowerCase() }, replace: true }); }
    } catch (err) { setError(err instanceof Error ? err.message : 'Unable to complete this action.'); }
    finally { setPassword(''); setConfirm(''); pending.current = false; setBusy(false); }
  }
  return <AuthLayout eyebrow={verification ? 'Account activation' : 'Student registration'} title={verification ? 'Activate your account' : 'Create your learner account'} description={verification ? 'Confirm your registration using your email and password.' : 'Join BandUp to practise IELTS and save your progress.'}>
    {user ? <p className="auth-notice">Sign out before creating or activating another account.</p> : <form className="auth-form" noValidate onSubmit={submit}>
      {!verification && <div className="contact-fields"><Input placeholder="e.g. Alex" label="First name" value={first} onChange={e=>setFirst(e.target.value)} required disabled={busy} autoComplete="given-name"/><Input placeholder="e.g. Nguyen" label="Last name" value={last} onChange={e=>setLast(e.target.value)} required disabled={busy} autoComplete="family-name"/></div>}
      <Input placeholder="e.g. alex@example.com" leadingIcon={<Icon name="mail" size={17}/>} label="Email address" type="email" value={email} onChange={e=>setEmail(e.target.value)} required disabled={busy} autoComplete="email"/>
      <PasswordField placeholder={verification ? 'Enter your password' : 'Create a password'} label="Password" value={password} onChange={e=>setPassword(e.target.value)} required disabled={busy} autoComplete={verification ? 'current-password' : 'new-password'} helperText={verification ? undefined : 'At least 8 characters, including a letter and a number.'}/>
      {!verification && <PasswordField placeholder="Re-enter your password" label="Confirm password" value={confirm} onChange={e=>setConfirm(e.target.value)} required disabled={busy} autoComplete="new-password"/>}
      {error && <p className="auth-error" role="alert">{error}</p>}
      <Button type="submit" busy={busy}>{verification ? 'Activate account' : 'Create account'}</Button>
      <p className="auth-smallprint">{verification ? 'Email ownership is not verified by this step.' : register?'Your account is active after registration.':'Account information is stored on this device. No verification email is sent.'}</p>
    </form>}
    <div className="auth-link-row"><Link to="/login">{verification ? 'Back to log in' : 'Already have an account? Log in'}</Link></div>
    <Link className="text-link" to="/signup">Back to sign up</Link>
  </AuthLayout>;
}
