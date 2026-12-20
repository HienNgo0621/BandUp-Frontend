import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { DevelopmentApplications } from '../runtime/developmentApplications';
import { AuthLayout } from '../components/layout/AuthLayout';
import { Feedback } from '../components/ui/Feedback';
import { Input } from '../components/ui/Input';
import { Icon } from '../components/ui/Icon';
import { PasswordField } from '../components/ui/PasswordField';
import { Button } from '../components/ui/Button';
import { EvidencePicker } from '../components/auth/EvidencePicker';
import { applicationDraftStore, type ApplicationDraft, type ApplicationDraftStore } from '../services/auth/applicationDraft';
const empty = (): ApplicationDraft => ({ first: '', last: '', email: '', qualification: '', files: [] });
export function TeacherApplicationDraft({ store = applicationDraftStore, applications }: { store?: ApplicationDraftStore; applications?: DevelopmentApplications }) {
  const navigate = useNavigate();
  const [draft, setDraft] = useState<ApplicationDraft>(empty); const [password, setPassword] = useState(''); const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(true); const [error, setError] = useState(''); const [notice, setNotice] = useState(''); const [unavailable, setUnavailable] = useState(false);
  const mounted = useRef(false); const pending = useRef(true);
  useEffect(() => { let current = true; mounted.current = true; pending.current = true; setBusy(true);
    void store.load().then(value => { if (current && value) { setDraft(value); setNotice('Previous form entries restored. Enter your password again.'); } }, () => { if (current) { setError('The local draft could not be read. Reload before saving.'); setUnavailable(true); } }).finally(() => { if (current) { pending.current = false; setBusy(false); } });
    return () => { current = false; mounted.current = false; }; }, [store]);
  const field = (name: 'first' | 'last' | 'email' | 'qualification' | 'phone' | 'ieltsBand' | 'certificateType' | 'experience', value: string) => { setNotice(''); setDraft(old => ({ ...old, [name]: value })); };
  async function save(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault(); if (pending.current || unavailable) return;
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
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!applications || pending.current || unavailable) return;
    setError(''); setNotice('');
    const missing=[...(!draft.first.trim()?['First name']:[]),...(!draft.last.trim()?['Last name']:[]),...(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email.trim())?['Valid email address']:[]),...(!password?['Password']:[]),...(!confirm?['Confirm password']:[]),...(!draft.qualification.trim()?['Qualifications']:[]),...(!draft.files.length?['Certificate or evidence']:[])];
    if(missing.length){setError('Complete: '+missing.join(', ')+'.');return;}
    if(draft.ieltsBand?.trim()&&(!/^(?:[0-8](?:\.0|\.5)?|9(?:\.0)?)$/.test(draft.ieltsBand.trim()))){setError('IELTS band must be from 0 to 9 in half-band increments.');return;}
    if (password !== confirm || password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) { setError('Enter matching passwords with at least 8 characters, a letter and a number.'); return; }
    if (!draft.files.length) { setError('Attach at least one certificate or evidence file.'); return; }
    pending.current = true; setBusy(true);
    try {
      await applications.submit(draft, password);
      if (mounted.current) { setPassword(''); setConfirm(''); setNotice('Application submitted for review. You can check its status when you sign in.'); }
      if (!mounted.current) return;
      try { await store.clear(); if (mounted.current) navigate('/login?view=application-status', { state: { applicationEmail: draft.email.trim(), applicationSubmitted: true }, replace: true }); }
      catch { if (mounted.current) setNotice('Application submitted. Previous form entries could not be cleared; check your status from the sign-in page.'); }
    } catch (err) { if (mounted.current) setError(err instanceof Error ? err.message : 'Application could not be submitted. Check its status before retrying.'); }
    finally { pending.current = false; if (mounted.current) setBusy(false); }
  }
  async function clear() {
    if (pending.current || unavailable) return; pending.current = true; setBusy(true); setError(''); setNotice('');
    try { await store.clear(); if (mounted.current) { setDraft(empty()); setPassword(''); setConfirm(''); setNotice('Local draft and evidence removed.'); } }
    catch { if (mounted.current) setError('Unable to remove the saved draft.'); }
    finally { pending.current = false; if (mounted.current) setBusy(false); }
  }
  return <AuthLayout eyebrow="Volunteer with us" title="Volunteer as a teacher" description="Tell us about your experience and supporting qualifications.">
    <form className="auth-form application-draft-form" noValidate onSubmit={applications ? submit : save}>
      <div className="contact-fields"><Input placeholder="e.g. Alex" label="First name" autoComplete="given-name" required value={draft.first} onChange={e=>field('first',e.target.value)} disabled={busy}/><Input placeholder="e.g. Nguyen" label="Last name" autoComplete="family-name" required value={draft.last} onChange={e=>field('last',e.target.value)} disabled={busy}/></div>
      <Input placeholder="e.g. alex@example.com" leadingIcon={<Icon name="mail" size={17}/>} label="Email address" type="email" autoComplete="email" required value={draft.email} onChange={e=>field('email',e.target.value)} disabled={busy}/>
      <div className="contact-fields"><PasswordField placeholder="Create a password" label="Password" autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} disabled={busy}/><PasswordField placeholder="Re-enter your password" label="Confirm password" autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)} disabled={busy}/></div>
      <p className="auth-smallprint">{applications ? "At least 8 characters, including a letter and a number." : "Passwords are optional for a local draft and are not stored."}</p>
      <Input label="Qualifications" placeholder="IELTS score or TEFL/CELTA" required value={draft.qualification} onChange={e=>field('qualification',e.target.value)} disabled={busy}/>
      <div className="contact-fields"><Input placeholder="e.g. +84 912 345 678" label="Contact phone (optional)" type="tel" maxLength={40} value={draft.phone??''} onChange={e=>field('phone',e.target.value)} disabled={busy}/><Input label="IELTS band (optional)" inputMode="decimal" placeholder="e.g. 8.0" value={draft.ieltsBand??''} onChange={e=>field('ieltsBand',e.target.value)} disabled={busy}/></div>
      <Input label="Certificate type (optional)" placeholder="IELTS, CELTA, TEFL..." maxLength={120} value={draft.certificateType??''} onChange={e=>field('certificateType',e.target.value)} disabled={busy}/>
      <label className="input-label">Teaching experience (optional)<textarea placeholder="e.g. 3 years of teaching IELTS Writing and Speaking" className="inp" rows={3} maxLength={1000} value={draft.experience??''} onChange={e=>field('experience',e.target.value)} disabled={busy}/></label>
      <EvidencePicker files={draft.files} disabled={busy || unavailable} onChange={files=>{setDraft(old=>({...old,files}));setNotice('');}}/>
      {error && <Feedback tone="error">{error}</Feedback>}
      {applications ? <Button type="submit" busy={busy} disabled={unavailable}>Submit application</Button> : <><Button type="submit" busy={busy} disabled={unavailable}>Save application draft</Button><Button variant="outline" disabled={busy || unavailable} onClick={()=>void clear()}>Clear local draft</Button></>}
      {notice && <Feedback tone="info">{notice}</Feedback>}
      <p className="auth-smallprint">{applications ? "Applications and attachments are stored on this device. Avoid submitting sensitive documents. No email is sent." : "Application submission is currently unavailable. Form entries remain on this device."}</p>
    </form><Link className="text-link" to="/signup">Back to sign up</Link>
  </AuthLayout>;
}
