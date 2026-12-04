import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AuthLayout } from '../components/layout/AuthLayout';
import { Input } from '../components/ui/Input';
import { PasswordField } from '../components/ui/PasswordField';
import { Button } from '../components/ui/Button';
import { EvidencePicker } from '../components/auth/EvidencePicker';
import { applicationDraftStore, type ApplicationDraft, type ApplicationDraftStore } from '../services/auth/applicationDraft';
const empty = (): ApplicationDraft => ({ first: '', last: '', email: '', qualification: '', files: [] });
export function TeacherApplicationDraft({ store = applicationDraftStore }: { store?: ApplicationDraftStore }) {
  const [draft, setDraft] = useState<ApplicationDraft>(empty); const [password, setPassword] = useState(''); const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(true); const [error, setError] = useState(''); const [notice, setNotice] = useState(''); const [unavailable, setUnavailable] = useState(false);
  const mounted = useRef(false); const pending = useRef(true);
  useEffect(() => { let current = true; mounted.current = true; pending.current = true; setBusy(true);
    void store.load().then(value => { if (current && value) { setDraft(value); setNotice('Local draft restored. Passwords are never saved.'); } }, () => { if (current) { setError('The local draft could not be read. Reload before saving.'); setUnavailable(true); } }).finally(() => { if (current) { pending.current = false; setBusy(false); } });
    return () => { current = false; mounted.current = false; }; }, [store]);
  const field = (name: 'first' | 'last' | 'email' | 'qualification', value: string) => { setNotice(''); setDraft(old => ({ ...old, [name]: value })); };
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (pending.current || unavailable) return;
    setError(''); setNotice('');
    if (!draft.first.trim() || !draft.last.trim() || !draft.qualification.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email.trim())) { setError('Complete your name, email and qualifications.'); return; }
    if ((password || confirm) && (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password) || password !== confirm)) { setError('Use at least 8 characters, a letter and a number, and matching passwords.'); return; }
    // Incomplete drafts may be saved, including after removing the last attachment.
    pending.current = true; setBusy(true);
    try { await store.save({ ...draft, first: draft.first.trim(), last: draft.last.trim(), email: draft.email.trim(), qualification: draft.qualification.trim() });
      if (mounted.current) { setPassword(''); setConfirm(''); setNotice('Draft and evidence saved in this browser. No application was submitted to Admin.'); }
    } catch { if (mounted.current) setError('Unable to save the local draft. Your current selections are retained.'); }
    finally { pending.current = false; if (mounted.current) setBusy(false); }
  }
  async function clear() {
    if (pending.current || unavailable) return; pending.current = true; setBusy(true); setError(''); setNotice('');
    try { await store.clear(); if (mounted.current) { setDraft(empty()); setPassword(''); setConfirm(''); setNotice('Local draft and evidence removed.'); } }
    catch { if (mounted.current) setError('Unable to remove the saved draft.'); }
    finally { pending.current = false; if (mounted.current) setBusy(false); }
  }
  return <AuthLayout eyebrow="Volunteer with us" title="Volunteer as a teacher" description="Tell us about your experience and supporting qualifications.">
    <form className="auth-form application-draft-form" onSubmit={save}>
      <div className="contact-fields"><Input label="First name" autoComplete="given-name" required value={draft.first} onChange={e=>field('first',e.target.value)} disabled={busy}/><Input label="Last name" autoComplete="family-name" required value={draft.last} onChange={e=>field('last',e.target.value)} disabled={busy}/></div>
      <Input label="Email address" type="email" autoComplete="email" required value={draft.email} onChange={e=>field('email',e.target.value)} disabled={busy}/>
      <div className="contact-fields"><PasswordField label="Password" autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} disabled={busy}/><PasswordField label="Confirm password" autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)} disabled={busy}/></div>
      <p className="auth-smallprint">Passwords are optional for a local draft and are not stored.</p>
      <Input label="Qualifications" placeholder="IELTS score or TEFL/CELTA" required value={draft.qualification} onChange={e=>field('qualification',e.target.value)} disabled={busy}/>
      <EvidencePicker files={draft.files} disabled={busy || unavailable} onChange={files=>{setDraft(old=>({...old,files}));setNotice('');}}/>
      {error && <p role="alert" className="auth-error">{error}</p>}
      <Button type="submit" busy={busy} disabled={unavailable}>Save application draft</Button>
      <Button variant="outline" disabled={busy || unavailable} onClick={()=>void clear()}>Clear local draft</Button>
      {notice && <p role="status" className="auth-notice">{notice}</p>}
      <p className="auth-smallprint">For development only: files and draft details stay in this browser. Use sample details; clear the draft before closing the tab. Submission, applicant verification and server upload require the account service.</p>
    </form><Link className="text-link" to="/signup">Back to sign up</Link>
  </AuthLayout>;
}
