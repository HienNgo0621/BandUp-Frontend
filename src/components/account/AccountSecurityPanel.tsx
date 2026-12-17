import { useEffect, useRef, useState } from 'react';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Feedback } from '../ui/Feedback';
import { Icon } from '../ui/Icon';
import { PasswordField } from '../ui/PasswordField';
import { useAccountSecurity } from '../../runtime/AccountSecurityContext';

export function AccountSecurityPanel({ api = false }: { api?: boolean }) {
  const security=useAccountSecurity();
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
  return <Card className="profile-details settings-card"><div className="settings-card-heading"><span className="settings-symbol"><Icon name="shield-check" size={21}/></span><div><h2>Security</h2><p>Keep your account protected.</p></div></div><div className="settings-action-row"><div><h3>Change password</h3><p>Use a different password to protect your account.</p></div>{(security||api)&&!editing&&<Button variant="outline" onClick={()=>{setSaved(false);setEditing(true);}}>Change password</Button>}</div>
    {!security&&<Feedback tone="info">Password changes are unavailable in this environment.</Feedback>}
    {editing&&<form className="account-security-form profile-form" onSubmit={e=>{e.preventDefault();void submit();}}>
      <PasswordField label="Current password" autoComplete="current-password" required value={current} disabled={busy||!security} onChange={e=>{setCurrent(e.target.value);setError('');}}/>
      <div className="profile-fields"><PasswordField label="New password" autoComplete="new-password" required minLength={8} value={next} disabled={busy||!security} helperText="At least 8 characters, a letter and a number." onChange={e=>{setNext(e.target.value);setError('');}}/><PasswordField label="Confirm new password" autoComplete="new-password" required value={confirm} disabled={busy||!security} onChange={e=>{setConfirm(e.target.value);setError('');}}/></div>
      {error&&<Feedback tone="error">{error}</Feedback>}<div className="profile-actions"><Button type="submit" busy={busy} disabled={!security||!current||!next||!confirm}>Update password</Button><Button variant="outline" disabled={busy} onClick={reset}>Cancel</Button></div>
    </form>}
    {saved&&<Feedback tone="success">Password updated. Use your new password the next time you log in.</Feedback>}
    {!api && <small className="account-security-meta"><Icon name="info" size={16}/> Local development account. Server-side session revocation and password recovery are not connected.</small>}</Card>;
}
