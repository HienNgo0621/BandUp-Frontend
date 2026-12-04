import { useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AuthLayout } from '../components/layout/AuthLayout';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { PasswordField } from '../components/ui/PasswordField';
import { useToast } from '../components/ui/Toast';
import { useAuth } from '../hooks/useAuth';
import { loginDestination } from '../services/auth/loginDestination';

export function LoginPage() {
  const { user, login } = useAuth();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { showToast } = useToast();
  const from = (location.state as { from?: unknown } | null)?.from;
  if (user) return <Navigate to={loginDestination(user.role, from)} replace />;

  const finish = async () => {
    if (submitting.current) return;
    submitting.current = true; setError(''); setBusy(true);
    let result: Awaited<ReturnType<typeof login>>;
    try { result = await login(identifier, password); }
    catch { result = { ok: false, reason: 'unavailable' }; }
    finally { submitting.current = false; setBusy(false); }
    if (!result.ok) {
      const message = result.reason === 'blocked' ? 'This account has been blocked. Please contact support.' : result.reason === 'pending' ? 'Your account is not active yet. Complete verification or wait for the application decision.' : result.reason === 'unavailable' ? 'This browser could not save your session.' : 'The email or user ID and password do not match.';
      setError(message); showToast(message, 'error'); return;
    }
    navigate(loginDestination(result.user.role, from), { replace: true });
  };

  return <AuthLayout eyebrow="BandUp IELTS" title="Welcome back" description="Log in to continue your IELTS journey.">
    <form className="auth-form" onSubmit={(event) => { event.preventDefault(); void finish(); }}>
      <Input label="User ID or email" value={identifier} onChange={(event) => setIdentifier(event.target.value)} autoComplete="username" required />
      <PasswordField label="Password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" required />
      {error ? <p className="auth-error" role="alert">{error}</p> : null}
      <Button type="submit" busy={busy}>Log in</Button>
    </form>
    <div className="auth-link-row"><Link to="/signup">Create an account</Link><Link to="/forgot-password">Forgot password?</Link></div>
  </AuthLayout>;
}
