import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { PasswordField } from '../components/ui/PasswordField';
import { useAuth } from '../hooks/useAuth';
import { useAccountSecurity } from '../runtime/AccountSecurityContext';
import { Heading } from './WorkspaceViews';
import '../styles/profile.css';

export function AccountSettingsPage() {
  const security=useAccountSecurity();const {user}=useAuth();
  const [editing,setEditing]=useState(false);const [current,setCurrent]=useState('');const [next,setNext]=useState('');const [confirm,setConfirm]=useState('');
  const [busy,setBusy]=useState(false);const [error,setError]=useState('');const [saved,setSaved]=useState(false);
  const pending=useRef(false);const mounted=useRef(false);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  function reset(){setCurrent('');setNext('');setConfirm('');setError('');setEditing(false);}
  async function submit(){
    if(!security||pending.current)return;setSaved(false);setError('');
    if(next!==confirm){setError('New passwords do not match.');return;}
    pending.current=true;setBusy(true);
    try{await security.changePassword(current,next);if(mounted.current){reset();setSaved(true);}}
    catch(e){if(mounted.current)setError(e instanceof Error?e.message:'Unable to change password.');}
    finally{pending.current=false;if(mounted.current)setBusy(false);}
  }
  return <><Heading name="Settings" text="Manage your account security."/><section className="profile-grid"><Card className="profile-details"><h2>Security</h2><p>Keep your account protected.</p><div className="profile-summary"><div><h3 className="profile-name">Change password</h3><p>Use a different password to protect your account.</p></div></div>
    {!security?<p role="status">Password changes are unavailable in this environment.</p>:!editing?<div className="profile-actions"><Button variant="outline" onClick={()=>{setSaved(false);setEditing(true);}}>Change password</Button></div>:<form className="account-security-form profile-form" onSubmit={e=>{e.preventDefault();void submit();}}>
      <PasswordField label="Current password" autoComplete="current-password" required value={current} disabled={busy} onChange={e=>{setCurrent(e.target.value);setError('');}}/>
      <div className="profile-fields"><PasswordField label="New password" autoComplete="new-password" required minLength={8} value={next} disabled={busy} helperText="At least 8 characters, a letter and a number." onChange={e=>{setNext(e.target.value);setError('');}}/><PasswordField label="Confirm new password" autoComplete="new-password" required value={confirm} disabled={busy} onChange={e=>{setConfirm(e.target.value);setError('');}}/></div>
      {error&&<p role="alert">{error}</p>}<div className="profile-actions"><Button type="submit" busy={busy} disabled={!current||!next||!confirm}>Update password</Button><Button variant="outline" disabled={busy} onClick={reset}>Cancel</Button></div>
    </form>}
    {saved&&<p role="status" className="profile-success">Password updated. Use your new password the next time you log in.</p>}
    <small className="account-security-meta">Local development account. Server-side session revocation and password recovery are not connected.</small></Card>
    <Card className="profile-details"><h2>Personal information</h2><p>View or edit your display name.</p>{user&&<div className="profile-actions"><Link className="btn b4" to={`/workspace/${user.role}/account`}>My account</Link></div>}</Card></section></>;
}
